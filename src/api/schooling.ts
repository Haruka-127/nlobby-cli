import type { ApiContext } from "./context.js";
import { logger } from "../logger.js";
import { loadPortalPage } from "./secure-portal.js";
import {
  parseSchoolingHtml,
  extractEntryIdFromDetailUrl,
} from "./parsers/schooling.js";
import {
  parseSchoolingDetailHtml,
  buildSchoolingDetailPath,
} from "./parsers/schooling-detail.js";
import type { SchoolingPageData, SchoolingEntryDetail } from "../types.js";
export { parseSchoolingHtml, parseSchoolingDetailHtml };

const SCHOOLING_TOP_PATH = "/mypage/schooling/top";

export async function getSchooling(
  ctx: ApiContext,
): Promise<SchoolingPageData> {
  logger.info("[INFO] Fetching schooling page from secure portal...");

  const { portal, html, finalUrl } = await loadPortalPage(
    ctx,
    SCHOOLING_TOP_PATH,
  );

  const parsed = parseSchoolingHtml(html);

  const sessions = parsed.sessions.map((session) => ({
    ...session,
    entryId: session.entryId ?? extractEntryIdFromDetailUrl(session.detailUrl),
    detailUrl: session.detailUrl?.startsWith("http")
      ? session.detailUrl
      : session.detailUrl
        ? `https://${portal.secureHost}${session.detailUrl}`
        : undefined,
  }));

  logger.info(
    `[SUCCESS] Parsed ${parsed.sessions.length} schooling entries from secure portal`,
  );

  return {
    studentNo: portal.studentNo,
    secureHost: portal.secureHost,
    callbackUrl: portal.callbackUrl,
    targetUrl: portal.targetUrl,
    finalUrl,
    sessions,
    summary: parsed.summary,
  };
}

export async function getSchoolingPageHtml(ctx: ApiContext): Promise<string> {
  const { html } = await loadPortalPage(ctx, SCHOOLING_TOP_PATH);
  return html;
}

export async function getSchoolingDetail(
  ctx: ApiContext,
  entryId: string,
): Promise<SchoolingEntryDetail> {
  const normalizedEntryId = entryId.trim();
  if (!/^\d+$/.test(normalizedEntryId)) {
    throw new Error(
      `Invalid schooling entry ID: ${entryId}. Expected a numeric entryId.`,
    );
  }

  logger.info(
    `[INFO] Fetching schooling detail for entryId=${normalizedEntryId}...`,
  );

  const detailPath = buildSchoolingDetailPath(normalizedEntryId);
  const { portal, html, finalUrl } = await loadPortalPage(ctx, detailPath);

  const parsed = parseSchoolingDetailHtml(html, normalizedEntryId);

  return {
    ...parsed,
    studentNo: portal.studentNo,
    secureHost: portal.secureHost,
    callbackUrl: portal.callbackUrl,
    targetUrl: portal.targetUrl,
    finalUrl,
    detailUrl: `https://${portal.secureHost}${detailPath}`,
  };
}

export async function getSchoolingDetailPageHtml(
  ctx: ApiContext,
  entryId: string,
): Promise<string> {
  const detailPath = buildSchoolingDetailPath(entryId.trim());
  const { html } = await loadPortalPage(ctx, detailPath);
  return html;
}
