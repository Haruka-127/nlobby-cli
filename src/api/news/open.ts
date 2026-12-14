import type { ApiContext } from "../context.js";
import { CONFIG } from "../../config.js";
import {
  buildPuppeteerCookies,
  launchHeadlessBrowser,
} from "../secure-portal.js";

export async function openArticle(ctx: ApiContext, id: string): Promise<void> {
  const url = new URL(`/news/${encodeURIComponent(id)}`, CONFIG.nlobby.baseUrl);
  const cookies = ctx.httpClient.defaults.headers.Cookie;
  if (url.origin !== "https://nlobby.nnn.ed.jp" || !cookies) {
    throw new Error("A signed-in N Lobby browser session is required.");
  }
  const browser = await launchHeadlessBrowser();
  try {
    const page = await browser.newPage();
    await page.setCookie(...buildPuppeteerCookies(cookies, url.hostname));
    const response = await page.goto(url.href, {
      waitUntil: "networkidle2",
      timeout: 20000,
    });
    const finalUrl = new URL(page.url());
    if (
      !response?.ok() ||
      finalUrl.origin !== url.origin ||
      finalUrl.pathname.replace(/\/$/, "") !== url.pathname
    ) {
      throw new Error("Article view unavailable. Check your login.");
    }
  } finally {
    await browser.close();
  }
}
