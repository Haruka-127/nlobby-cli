import { z } from "zod/v4";
import type { ApiContext } from "../context.js";
import type {
  NLobbyAnnouncement,
  NLobbyNewsDetail,
  UnreadNewsInfo,
  UnreadNewsItem,
} from "../../types.js";

export interface UnreadOptions {
  page?: number;
  limit?: number;
  includeBody?: boolean;
}

const id = z.union([z.string(), z.number()]).transform(String);
const summarySchema = z.object({
  totalCount: z.number().int().nonnegative(),
  byMentorNewsCount: z.number().optional(),
  hasImportantNews: z.boolean().optional(),
  topUnreadNewsIds: z.array(id).default([]),
  unreadNews: z.array(z.object({ id }).passthrough()).default([]),
});

function parseSummary(value: unknown) {
  const data =
    value && typeof value === "object" && "data" in value ? value.data : value;
  const summary = summarySchema.safeParse(
    typeof data === "number" ? { totalCount: data } : data,
  );
  if (!summary.success)
    throw new Error("Unread count unavailable or unrecognized.");
  return summary.data;
}

function bodyOf(...parts: unknown[]): string | undefined {
  return parts.find(
    (part): part is string =>
      typeof part === "string" &&
      !!part.trim() &&
      !/^\$[\w]+$/.test(part.trim()),
  );
}

function asUnreadItem(id: string, item?: NLobbyAnnouncement): UnreadNewsItem {
  const date =
    item && Number.isFinite(item.publishedAt.getTime())
      ? item.publishedAt.toISOString()
      : undefined;
  return {
    id,
    microCmsId: "",
    menuName: item?.menuName ? [item.menuName] : [],
    title: item?.title ?? `News #${id}`,
    isImportant: Boolean(item?.isImportant),
    isByMentor: Boolean(item?.isByMentor),
    isRead: false,
    publishedAt: date,
    updatedAt: date,
    description: bodyOf(item?.content),
  };
}

async function populateBodies(
  items: UnreadNewsItem[],
  fetchDetail: (id: string) => Promise<NLobbyNewsDetail>,
) {
  const errors: UnreadNewsInfo["bodyErrors"] = [];
  const missing = items.filter((item) => !bodyOf(item.description));
  // Bound concurrent requests and retry only timed-out reads.
  for (let offset = 0; offset < missing.length; offset += 3) {
    await Promise.all(
      missing.slice(offset, offset + 3).map(async (item) => {
        try {
          const detail = await fetchDetail(item.id).catch((error) => {
            if (
              error?.code === "ETIMEDOUT" ||
              error?.name === "AbortError" ||
              /timed?\s*out/i.test(error?.message)
            )
              return fetchDetail(item.id);
            throw error;
          });
          item.description = bodyOf(detail.content, detail.description);
          if (!item.description) throw new Error("No readable article body.");
        } catch (error) {
          errors.push({
            id: item.id,
            error:
              error instanceof Error ? error.message : "Detail unavailable",
          });
        }
      }),
    );
  }
  return errors;
}

export async function loadUnreadNews(
  ctx: ApiContext,
  fetchList: () => Promise<NLobbyAnnouncement[]>,
  fetchDetail: (id: string) => Promise<NLobbyNewsDetail>,
  { page = 1, limit = 10, includeBody = false }: UnreadOptions = {},
): Promise<UnreadNewsInfo> {
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    throw new Error("Use a positive page and a limit between 1 and 100.");
  }
  let summary;
  try {
    summary = parseSummary(await ctx.trpcClient.call("news.getUnreadNewsInfo"));
  } catch {
    summary = parseSummary(
      await ctx.trpcClient.call("news.getUnreadNewsCount"),
    );
  }
  const warnings: string[] = [];
  const entries = new Map<string, UnreadNewsItem>();
  for (const row of summary.unreadNews) {
    if (row.isRead === true) continue;
    entries.set(row.id, {
      ...asUnreadItem(row.id),
      ...row,
      description: bodyOf(row.description, row.content),
    });
  }
  for (const key of summary.topUnreadNewsIds) {
    if (!entries.has(key)) entries.set(key, asUnreadItem(key));
  }
  if (summary.totalCount > entries.size || summary.topUnreadNewsIds.length) {
    try {
      for (const item of await fetchList()) {
        if (item.isRead === true) {
          entries.delete(item.id);
          continue;
        }
        const preview = entries.get(item.id);
        if (!item.isUnread && !preview) continue;
        const full = asUnreadItem(item.id, item);
        entries.set(item.id, {
          ...preview,
          ...full,
          description: bodyOf(preview?.description, full.description),
        });
      }
    } catch (error) {
      warnings.push(
        error instanceof Error ? error.message : "News list unavailable.",
      );
    }
  }
  if (entries.size !== summary.totalCount) {
    warnings.push(
      `Located ${entries.size} of ${summary.totalCount} reported unread articles. The list may be incomplete or have changed.`,
    );
  }
  const all = [...entries.values()];
  const unreadNews = all.slice((page - 1) * limit, page * limit);
  const bodyErrors = includeBody
    ? await populateBodies(unreadNews, fetchDetail)
    : [];
  return {
    totalCount: summary.totalCount,
    byMentorNewsCount:
      summary.byMentorNewsCount ?? all.filter((item) => item.isByMentor).length,
    hasImportantNews:
      summary.hasImportantNews ?? all.some((item) => item.isImportant),
    page,
    limit,
    availableCount: all.length,
    returnedCount: unreadNews.length,
    nextPage: page * limit < all.length ? page + 1 : null,
    partial: !!(warnings.length || bodyErrors.length),
    warnings,
    bodyErrors,
    unreadNews,
  };
}
