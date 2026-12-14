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
export type { UnreadOptions } from "./news/unread.js";
import { loadUnreadNews, type UnreadOptions } from "./news/unread.js";
import { HttpClientError } from "../http-client.js";
import { openArticle } from "./news/open.js";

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

    if (
      news.length ||
      /"news"\s*:\s*\[\s*\]|お知らせがありません|お知らせはありません|No rows/i.test(
        html.replaceAll('\\"', '"'),
      )
    ) {
      return news;
    }
    throw new Error(
      "News list unavailable. Check your login or the page format.",
    );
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
    const newsUrl = `/news/${encodeURIComponent(newsId)}`;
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
): Promise<void> {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("Invalid news ID.");
  try {
    await ctx.trpcClient.call("news.upsertBrowsingHistory", id, {
      postOnly: true,
    });
  } catch (error) {
    if (!(error instanceof HttpClientError && error.response?.status === 404))
      throw error;
    // The official detail view may record the visit even when the old mutation is unavailable.
    try {
      await openArticle(ctx, id);
    } catch (browserError) {
      throw new Error(
        `Read endpoint returned 404. Could not open article: ${browserError instanceof Error ? browserError.message : "browser unavailable"}`,
      );
    }
  }
  const item = (await getNews(ctx)).find((article) => article.id === id);
  if (
    item?.isRead === true ||
    (item?.isRead === undefined && item?.isUnread === false)
  )
    return;
  throw new Error(
    item?.isUnread
      ? "Article is still unread after the update."
      : "Read status could not be verified for this article.",
  );
}

export function getUnreadNewsInfo(
  ctx: ApiContext,
  options?: UnreadOptions,
): Promise<UnreadNewsInfo> {
  return loadUnreadNews(
    ctx,
    () => getNews(ctx),
    (id) => getNewsDetail(ctx, id),
    options,
  );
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
  if (
    new URL(attachment.href).origin !== new URL(CONFIG.nlobby.baseUrl).origin
  ) {
    throw new Error("Attachment URL is outside N Lobby.");
  }
  const outputPath = path.resolve(outputDir, path.basename(targetName));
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
