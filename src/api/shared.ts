import { pageAccessIssue } from "./page-access.js";
import type { ApiContext } from "./context.js";
import { CONFIG } from "../config.js";
import { logger } from "../logger.js";
import { HttpClientError } from "../http-client.js";

export async function fetchRenderedHtml(
  ctx: ApiContext,
  url: string,
): Promise<string> {
  const readPage = async () => {
    const response = await ctx.httpClient.get(url, {
      headers: {
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "ja,en-US;q=0.7,en;q=0.3",
        "Accept-Encoding": "gzip, deflate, br",
        Connection: "keep-alive",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Cache-Control": "max-age=0",
        "User-Agent": CONFIG.userAgent,
      },
      withCredentials: true,
    });

    if (typeof response.data !== "string") {
      throw new Error(`Non-string response received: ${typeof response.data}`);
    }
    const issue = pageAccessIssue(response.data, response.finalPath);
    if (issue === "access denied") {
      throw new Error(
        "Access denied by the portal. Check access to this page.",
      );
    }
    return { html: response.data, issue };
  };

  try {
    const page = await readPage();
    if (!page.issue) return page.html;

    // A long-running server may have a cached login while the CLI has renewed it.
    await ctx.sessions.refresh();
    const retry = await readPage();
    if (retry.issue) {
      throw new Error(
        `N Lobby returned a ${retry.issue} after session verification. Check access to the requested page.`,
      );
    }
    return retry.html;
  } catch (error) {
    logger.error(
      "HTML page request failed:",
      error instanceof Error ? error.message : "Unknown error",
    );

    if (error instanceof HttpClientError) {
      logger.debug("[DEBUG] HTTP Error Details:", {
        status: error.response?.status,
        statusText: error.response?.statusText,
        url: error.config?.url,
        hasData: Boolean(error.response?.data),
      });
    }

    throw error;
  }
}
