import type { ApiContext } from "./context.js";
import { CONFIG } from "../config.js";
import { logger } from "../logger.js";
import { HttpClientError } from "../http-client.js";

import { SessionError } from "../auth/session.js";

export async function healthCheck(ctx: ApiContext) {
  try {
    return { ok: true, ...(await ctx.sessions.refresh()) };
  } catch (error) {
    return {
      ok: false,
      reachable: error instanceof SessionError ? error.reachable : null,
      authenticated: error instanceof SessionError ? error.authenticated : null,
      error:
        error instanceof Error ? error.message : "Session verification failed.",
    };
  }
}

export async function debugConnection(
  ctx: ApiContext,
  endpoint: string = "/news",
): Promise<string> {
  const debugReport: string[] = [];

  debugReport.push("[INFO] N Lobby Connection Debug Report");
  debugReport.push("=".repeat(50));
  debugReport.push("");

  debugReport.push("[STATUS] Authentication Status:");
  debugReport.push(ctx.getCookieStatus());
  debugReport.push("");

  debugReport.push(`[NETWORK] Testing Basic Connectivity to ${endpoint}:`);
  try {
    const startTime = Date.now();
    const response = await ctx.httpClient.get(endpoint, {
      headers: {
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "User-Agent": CONFIG.userAgent,
      },
      withCredentials: true,
      timeout: 10000,
    });
    const endTime = Date.now();

    debugReport.push(`[SUCCESS] Response received (${endTime - startTime}ms)`);
    debugReport.push(
      `[STATUS] Status: ${response.status} ${response.statusText}`,
    );
    debugReport.push(
      `[SIZE] Content Length: ${typeof response.data === "string" ? response.data.length : "unknown"}`,
    );

    if (typeof response.data === "string") {
      const data = response.data.toLowerCase();
      debugReport.push("");
      debugReport.push("[INFO] Content Analysis:");

      if (
        data.includes("ログイン") ||
        data.includes("login") ||
        data.includes("sign-in")
      ) {
        debugReport.push(
          "[WARNING] Contains login keywords - may need authentication",
        );
      }

      if (data.includes("unauthorized") || data.includes("access denied")) {
        debugReport.push("[BLOCKED] Access denied detected");
      }

      if (
        data.includes("news") ||
        data.includes("announcement") ||
        data.includes("お知らせ")
      ) {
        debugReport.push("[SUCCESS] Contains news/announcement content");
      }
    }
  } catch (error) {
    debugReport.push("[ERROR] Basic connectivity failed");
    if (error instanceof HttpClientError) {
      debugReport.push(
        `[STATUS] Error Status: ${error.response?.status || "unknown"}`,
      );
    } else {
      debugReport.push(
        `[DATA] Error: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  debugReport.push("");
  debugReport.push("[NETWORK] Network Information:");
  debugReport.push(`[URL] Base URL: ${ctx.httpClient.defaults.baseURL ?? ""}`);
  debugReport.push(`[TIMEOUT] Timeout: ${ctx.httpClient.defaults.timeout}ms`);

  debugReport.push("");
  debugReport.push("=".repeat(50));
  debugReport.push("[TARGET] Recommendations:");

  const hasHttpCookies = !!ctx.httpClient.defaults.headers["Cookie"];
  const hasNextAuthCookies = ctx.nextAuth.isAuthenticated();

  if (!hasHttpCookies && !hasNextAuthCookies) {
    debugReport.push("1. Run interactive_login to authenticate");
  } else if (hasHttpCookies && hasNextAuthCookies) {
    debugReport.push("1. Authentication looks good - issue may be server-side");
    debugReport.push("2. Try different endpoints or wait and retry");
  }

  return debugReport.join("\n");
}

export async function testPageContent(
  ctx: ApiContext,
  endpoint: string = "/news",
  maxLength: number = 1000,
): Promise<string> {
  try {
    logger.info(`[INFO] Testing page content for ${endpoint}...`);

    const response = await ctx.httpClient.get(endpoint, {
      headers: {
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ja,en-US;q=0.7,en;q=0.3",
        "User-Agent": CONFIG.userAgent,
      },
      withCredentials: true,
      timeout: 10000,
    });

    if (typeof response.data === "string") {
      const content = response.data;
      const sample = content.substring(0, maxLength);

      const analysis = [];
      analysis.push(`Status: ${response.status} ${response.statusText}`);
      analysis.push(`Content Length: ${content.length} characters`);
      analysis.push(
        `Content Type: ${response.headers["content-type"] || "unknown"}`,
      );
      analysis.push("");

      const lowerContent = content.toLowerCase();
      if (lowerContent.includes("ログイン") || lowerContent.includes("login")) {
        analysis.push(
          "[WARNING] Page contains login keywords - may not be authenticated",
        );
      } else if (
        lowerContent.includes("news") ||
        lowerContent.includes("お知らせ")
      ) {
        analysis.push("[SUCCESS] Page appears to contain news content");
      }

      analysis.push("");
      analysis.push("[DATA] Content Sample:");
      analysis.push("-".repeat(50));

      const result = analysis.join("\n") + "\n" + sample;

      if (content.length > maxLength) {
        return (
          result + `\n\n... (${content.length - maxLength} more characters)`
        );
      }

      return result;
    } else {
      return `Non-string response received: ${typeof response.data}`;
    }
  } catch (error) {
    logger.error(`[ERROR] Failed to test page content for ${endpoint}:`, error);

    if (error instanceof HttpClientError) {
      return `Error ${error.response?.status || "unknown"}: ${error.message || "Unknown error"}`;
    }

    return `Error: ${error instanceof Error ? error.message : "Unknown error"}`;
  }
}

export async function testTrpcEndpoint(
  ctx: ApiContext,
  method: string,
  params?: unknown,
): Promise<unknown> {
  try {
    logger.info(`[INFO] Testing tRPC endpoint: ${method}`);

    const result = await ctx.trpcClient.call(method, params);

    logger.info(`[SUCCESS] tRPC endpoint ${method} succeeded`);

    return {
      success: true,
      method,
      params,
      result,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    logger.error(`[ERROR] tRPC endpoint ${method} failed:`, error);

    const errorInfo: Record<string, unknown> = {
      success: false,
      method,
      params,
      error: error instanceof Error ? error.message : "Unknown error",
      timestamp: new Date().toISOString(),
    };

    if (error instanceof HttpClientError) {
      errorInfo.status = error.response?.status;
      errorInfo.statusText = error.response?.statusText;
      errorInfo.responseData = error.response?.data;
    }

    return errorInfo;
  }
}
