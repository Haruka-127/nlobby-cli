import type { Browser, CookieParam } from "puppeteer";
import { launchPuppeteerBrowser } from "../auth/puppeteer-launch.js";
import { CONFIG } from "../config.js";
import { lobbyOrigin } from "../auth/cookie-file.js";
import { pageAccessIssue } from "./page-access.js";
import type { ApiContext } from "./context.js";
import { getAccountInfoFromScript } from "./account.js";

export function resolveSecureHostFromStudentNo(studentNo: string): string {
  const identifier = studentNo.charAt(2)?.toUpperCase();
  if (!identifier) {
    return "secure.nnn.ed.jp";
  }

  if (identifier === "N") {
    return "secure.nnn.ed.jp";
  }

  if (!/[A-Z]/.test(identifier)) {
    return "secure.nnn.ed.jp";
  }

  return `${identifier.toLowerCase()}-secure.nnn.ed.jp`;
}

export function buildSecurePortalCallbackUrl(
  secureHost: string,
  portalPath: string,
): { targetUrl: string; callbackUrl: string } {
  const normalizedPath = portalPath.startsWith("/")
    ? portalPath
    : `/${portalPath}`;
  const targetUrl = `https://${secureHost}${normalizedPath}`;
  const callbackUrl = `https://nlobby.nnn.ed.jp/mypage/v1/callback?redirect_uri=${encodeURIComponent(targetUrl)}`;
  return { targetUrl, callbackUrl };
}

export function buildPuppeteerCookies(
  cookieHeader: string,
  domain: string,
): CookieParam[] {
  const cookies: CookieParam[] = [];

  for (const rawPart of cookieHeader.split(";")) {
    const part = rawPart.trim();
    if (!part) continue;

    const separatorIndex = part.indexOf("=");
    if (separatorIndex <= 0) continue;

    const name = part.slice(0, separatorIndex);
    const value = part.slice(separatorIndex + 1);

    cookies.push({
      name,
      value,
      domain,
      path: "/",
      secure: true,
      httpOnly:
        name.startsWith("__Secure-") ||
        name.startsWith("__Host-") ||
        name.toLowerCase().includes("session"),
      sameSite: "Lax",
    });
  }

  return cookies;
}

export async function launchHeadlessBrowser(): Promise<Browser> {
  return launchPuppeteerBrowser({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
}

export async function resolveSecurePortalContext(
  ctx: ApiContext,
  portalPath: string,
): Promise<{
  studentNo: string;
  secureHost: string;
  callbackUrl: string;
  targetUrl: string;
  cookies: CookieParam[];
}> {
  if (new URL(CONFIG.nlobby.baseUrl).origin !== lobbyOrigin)
    throw new Error("Student portal requires the official N Lobby origin.");
  const accountInfo = await getAccountInfoFromScript(ctx, "/", true);
  const studentNo = accountInfo.studentNo;

  if (!studentNo || studentNo.length < 3) {
    throw new Error(
      "Student number is missing from account information. Ensure you are authenticated and try again.",
    );
  }

  const secureHost = resolveSecureHostFromStudentNo(studentNo);
  const { targetUrl, callbackUrl } = buildSecurePortalCallbackUrl(
    secureHost,
    portalPath,
  );

  const cookieHeader = ctx.httpClient.defaults.headers["Cookie"];
  if (!cookieHeader || typeof cookieHeader !== "string") {
    throw new Error(
      "Authentication cookies are not set. Use nlobby login or nlobby cookies set first.",
    );
  }

  const cookies = buildPuppeteerCookies(cookieHeader, "nlobby.nnn.ed.jp");
  if (cookies.length === 0) {
    throw new Error(
      "Failed to parse authentication cookies for browser session.",
    );
  }

  return { studentNo, secureHost, callbackUrl, targetUrl, cookies };
}

export function assertPortalPage(
  expected: URL,
  actual: string,
  status?: number,
) {
  const url = new URL(actual);
  if (!status || status >= 400)
    throw new Error(
      `Student portal unavailable (HTTP ${status ?? "unknown"}).`,
    );
  if (
    url.origin !== expected.origin ||
    url.pathname.replace(/\/$/, "") !== expected.pathname.replace(/\/$/, "")
  ) {
    throw new Error(
      "Student portal did not open the requested page. Check sign-in and access permissions.",
    );
  }
}

export async function loadPortalPage(
  ctx: ApiContext,
  portalPath: string,
  searchPath?: (html: string) => string,
) {
  const { cookies, ...portal } = await resolveSecurePortalContext(
    ctx,
    portalPath,
  );
  const target = new URL(portal.targetUrl);
  const browser = await launchHeadlessBrowser();
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    await page.setUserAgent(CONFIG.userAgent);
    await page.setCookie(...cookies);
    async function read(url: string) {
      const response = await page.goto(url, {
        waitUntil: "networkidle2",
        timeout: 20000,
      });
      assertPortalPage(target, page.url(), response?.status());
      await page.waitForSelector("#main", { timeout: 5000 });
      const html = await page.$eval("#main", (element) => element.innerHTML);
      if (!html.trim())
        throw new Error("Student portal returned a blank page.");
      const issue = pageAccessIssue(html);
      if (issue)
        throw new Error(`Student portal returned a ${issue} response.`);
      return html;
    }
    let html = await read(portal.callbackUrl);
    if (searchPath) {
      // Keep the search form and its submission in one browser context.
      const query = new URL(searchPath(html), target);
      if (query.origin !== target.origin || query.pathname !== target.pathname)
        throw new Error("Unexpected portal search path.");
      html = await read(query.href);
    }
    const finalUrl = new URL(page.url());
    finalUrl.searchParams.delete("_");
    return { html, finalUrl: finalUrl.href, portal };
  } finally {
    await browser.close();
  }
}

export async function captureSecurePortalElement(options: {
  startUrl: string;
  cookies: CookieParam[];
  waitForSelector: string;
  screenshotName: string;
}): Promise<{
  base64: string;
  path: string;
  finalUrl: string;
  elementSize?: { width: number; height: number };
}> {
  const fs = await import("node:fs/promises");
  const os = await import("node:os");
  const path = await import("node:path");

  const browser = await launchHeadlessBrowser();

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    await page.setUserAgent(CONFIG.userAgent);

    if (options.cookies.length > 0) {
      await page.setCookie(...options.cookies);
    }

    await page.goto(options.startUrl, {
      waitUntil: "networkidle2",
      timeout: 60000,
    });

    await page.waitForSelector(options.waitForSelector, { timeout: 60000 });
    await new Promise((resolve) => setTimeout(resolve, 1000));

    const elementHandle = await page.$(options.waitForSelector);
    if (!elementHandle) {
      throw new Error(
        `Failed to locate element ${options.waitForSelector} for screenshot`,
      );
    }

    const buffer = (await elementHandle.screenshot({
      type: "png",
    })) as Buffer;

    const tmpDir = path.join(os.tmpdir(), "nlobby-student-card");
    await fs.mkdir(tmpDir, { recursive: true });
    const screenshotPath = path.join(tmpDir, options.screenshotName);
    await fs.writeFile(screenshotPath, buffer);

    const boundingBox = await elementHandle.boundingBox();
    const elementSize = boundingBox
      ? {
          width: Math.round(boundingBox.width),
          height: Math.round(boundingBox.height),
        }
      : undefined;

    return {
      base64: buffer.toString("base64"),
      path: screenshotPath,
      finalUrl: page.url(),
      elementSize,
    };
  } finally {
    await browser.close();
  }
}
