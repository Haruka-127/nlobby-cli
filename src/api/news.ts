import type { ApiContext } from "./context.js";
import { fetchRenderedHtml } from "./shared.js";
import { CONFIG } from "../config.js";
import { logger } from "../logger.js";
import fs from "node:fs/promises";
import path from "node:path";
import fetch from "node-fetch";
import type {
  NLobbyAnnouncement,
  NLobbyNewsDetail,
  UnreadNewsInfo,
} from "../types.js";

import { parseNewsFromHtml } from "./news/list.js";
import { parseNewsDetailFromHtml } from "./news/detail.js";
import {
  buildUnreadNewsFromCountFallback,
  unwrapUnreadNewsCountData,
  type UnreadNewsCountData,
} from "./news/unread.js";

export type NewsTab = "all" | "mentor";

export interface NewsListOptions {
  tab?: NewsTab;
}

export async function getNews(
  ctx: ApiContext,
  options: NewsListOptions = {},
): Promise<NLobbyAnnouncement[]> {
  const tab = options.tab ?? "all";
  const path = tab === "mentor" ? "/news?tab=mentor" : "/news";

  logger.info(`[INFO] Starting getNews with HTTP client (tab=${tab})...`);
  logger.info("[STATUS] Current authentication status:", ctx.getCookieStatus());

  try {
    const html = await fetchRenderedHtml(ctx, path);
    let news = parseNewsFromHtml(html);

    if (tab === "mentor") {
      news = news.map((item) => ({ ...item, isByMentor: true }));
    }

    if (news && news.length > 0) {
      logger.info(`[SUCCESS] Retrieved ${news.length} news items from HTML`);
      return news;
    } else {
      logger.warn(
        "[WARNING] getNews could not extract news items from HTML or fallback; returning empty list",
      );
      return [];
    }
  } catch (error) {
    logger.error("[ERROR] getNews failed:", error);

    if (error instanceof Error) {
      throw error;
    }

    throw new Error(
      `Failed to fetch news: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}

export async function getNewsDetail(
  ctx: ApiContext,
  newsId: string,
): Promise<NLobbyNewsDetail> {
  logger.info(`[INFO] Fetching news detail for ID: ${newsId}`);

  try {
    const newsUrl = `/news/${newsId}`;
    const html = await fetchRenderedHtml(ctx, newsUrl);
    const newsDetail = parseNewsDetailFromHtml(html, newsId);

    if (newsDetail) {
      return newsDetail;
    } else {
      throw new Error(
        `Failed to parse news detail from HTML for news ID: ${newsId}`,
      );
    }
  } catch (error) {
    logger.error(`[ERROR] getNewsDetail failed for ID ${newsId}:`, error);

    if (error instanceof Error) {
      throw error;
    }

    throw new Error(
      `Failed to fetch news detail for ID ${newsId}: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}

export async function markNewsAsRead(
  ctx: ApiContext,
  id: string,
): Promise<unknown> {
  logger.info(`[INFO] Marking news article ${id} as read`);
  try {
    const result = await ctx.trpcClient.call("news.upsertBrowsingHistory", id, {
      postOnly: true,
    });

    logger.info(`[SUCCESS] News article ${id} marked as read`);
    return result;
  } catch (error) {
    logger.error(`[ERROR] Failed to mark news ${id} as read:`, error);
    throw error;
  }
}

export async function getUnreadNewsInfo(
  ctx: ApiContext,
): Promise<UnreadNewsInfo> {
  logger.info("[INFO] Fetching unread news info...");
  try {
    const result = await ctx.trpcClient.call<UnreadNewsInfo>(
      "news.getUnreadNewsInfo",
    );
    logger.info("[SUCCESS] getUnreadNewsInfo succeeded");
    return result;
  } catch (primaryError) {
    logger.warn(
      "[WARNING] getUnreadNewsInfo unavailable, falling back to getUnreadNewsCount + news list",
    );
    try {
      const countData = unwrapUnreadNewsCountData(
        await ctx.trpcClient.call<
          UnreadNewsCountData | { data: UnreadNewsCountData }
        >("news.getUnreadNewsCount"),
      );
      const newsItems = await getNews(ctx);
      const result = buildUnreadNewsFromCountFallback(countData, newsItems);
      logger.info(
        `[SUCCESS] getUnreadNewsInfo fallback succeeded (${result.totalCount} unread)`,
      );
      return result;
    } catch (fallbackError) {
      logger.error("[ERROR] getUnreadNewsInfo fallback failed:", fallbackError);
      throw primaryError;
    }
  }
}

export async function downloadNewsAttachment(
  ctx: ApiContext,
  newsId: string,
  attachmentIndex: number = 0,
  outputDir: string = ".",
): Promise<string> {
  const detail = await getNewsDetail(ctx, newsId);
  const attachments = detail.attachments || [];
  if (attachments.length === 0) {
    throw new Error(`No attachments found for news ID: ${newsId}`);
  }
  if (attachmentIndex < 0 || attachmentIndex >= attachments.length) {
    throw new Error(
      `Attachment index out of range: ${attachmentIndex + 1} (available: 1-${attachments.length})`,
    );
  }

  const attachment = attachments[attachmentIndex];
  const targetName =
    attachment.downloadFileName ||
    attachment.fileName.split("/").pop() ||
    `news-${newsId}-attachment-${attachmentIndex + 1}.pdf`;
  const outputPath = path.resolve(outputDir, targetName);
  await fs.mkdir(path.dirname(outputPath), { recursive: true });

  const response = await fetch(attachment.href, {
    method: "GET",
    headers: {
      Cookie: ctx.httpClient.defaults.headers["Cookie"] || "",
      "User-Agent": CONFIG.userAgent,
      Referer: `${CONFIG.nlobby.baseUrl}/news/${newsId}`,
      Accept: "application/pdf,*/*",
    },
    redirect: "follow",
  });

  if (!response.ok) {
    throw new Error(
      `Failed to download attachment (${response.status} ${response.statusText})`,
    );
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  await fs.writeFile(outputPath, buffer);
  return outputPath;
}
