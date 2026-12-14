import * as cheerio from "cheerio";
import { CONFIG } from "../../config.js";
import { logger } from "../../logger.js";
import { extractNextFPushPayloads, findJsonEnd } from "./json.js";
import type { NLobbyAnnouncement, NewsItem } from "../../types.js";

function searchForNewsInData(obj: unknown, path: string = ""): unknown[] {
  if (!obj || typeof obj !== "object") return [];

  if (Array.isArray(obj)) {
    if (obj.length > 0) {
      const firstItem = obj[0];
      if (firstItem && typeof firstItem === "object") {
        const newsProperties = [
          "title",
          "name",
          "content",
          "publishedAt",
          "menuName",
          "createdAt",
          "updatedAt",
          "id",
        ];
        const hasNewsProperties = newsProperties.some(
          (prop) => prop in firstItem,
        );

        if (hasNewsProperties) {
          logger.info(
            `[INFO] Found potential news array at path: ${path}, length: ${obj.length}`,
          );
          return obj;
        }
      }
    }
    return [];
  }

  const results = [];
  for (const [key, value] of Object.entries(obj)) {
    const priorityKeys = [
      "news",
      "announcements",
      "data",
      "items",
      "list",
      "content",
      "notifications",
      "posts",
      "feed",
      "results",
    ];
    const searchPath = path ? `${path}.${key}` : key;

    if (priorityKeys.includes(key.toLowerCase())) {
      logger.info(`[INFO] Searching priority key: ${searchPath}`);
    }

    const foundArrays = searchForNewsInData(value, searchPath);
    results.push(...foundArrays);
  }

  return results;
}

function transformNewsToAnnouncements(
  newsData: unknown[],
): NLobbyAnnouncement[] {
  return newsData.map((item, index) => {
    const newsItem = item as NewsItem;

    let publishedDate = new Date();
    if (newsItem.publishedAt) {
      publishedDate = new Date(newsItem.publishedAt);
    } else if (newsItem.createdAt) {
      publishedDate = new Date(newsItem.createdAt);
    } else if (newsItem.updatedAt) {
      publishedDate = new Date(newsItem.updatedAt);
    } else if (newsItem.date) {
      publishedDate = new Date(newsItem.date);
    }

    const title =
      newsItem.title ||
      newsItem.name ||
      newsItem.subject ||
      newsItem.heading ||
      `News Item ${index + 1}`;

    const content =
      newsItem.content ||
      newsItem.description ||
      newsItem.body ||
      newsItem.text ||
      newsItem.summary ||
      "";

    const menuName = Array.isArray(newsItem.menuName)
      ? newsItem.menuName.join(", ")
      : newsItem.menuName;
    const category =
      newsItem.category ||
      menuName ||
      newsItem.type ||
      newsItem.classification ||
      "General";

    let priority: "high" | "medium" | "low" = "medium";
    if (
      newsItem.isImportant === true ||
      newsItem.important === true ||
      newsItem.priority === "high" ||
      newsItem.urgent === true
    ) {
      priority = "high";
    } else if (newsItem.priority === "low" || newsItem.minor === true) {
      priority = "low";
    }

    const newsId = newsItem.id || index;
    const fullUrl = `${CONFIG.nlobby.baseUrl}/news/${newsId}`;

    const announcement: NLobbyAnnouncement = {
      id: newsItem.id?.toString() || index.toString(),
      title,
      content,
      publishedAt: publishedDate,
      category,
      priority,
      targetAudience: (newsItem.targetAudience as (
        | "student"
        | "parent"
        | "staff"
      )[]) || ["student"],
      url: fullUrl,
      menuName,
      isImportant: Boolean(newsItem.isImportant),
      isRead:
        typeof newsItem.isRead === "boolean" ? newsItem.isRead : undefined,
      isUnread:
        typeof newsItem.isRead === "boolean"
          ? !newsItem.isRead
          : typeof newsItem.isUnread === "boolean"
            ? newsItem.isUnread
            : undefined,
      isByMentor: Boolean(newsItem.isByMentor),
      ...Object.fromEntries(
        Object.entries(newsItem).filter(
          ([key]) =>
            ![
              "id",
              "title",
              "content",
              "publishedAt",
              "category",
              "priority",
              "isUnread",
              "isRead",
              "menuName",
              "url",
            ].includes(key),
        ),
      ),
    };

    return announcement;
  });
}

function parseAnnouncementsWithCheerio(html: string): NLobbyAnnouncement[] {
  try {
    logger.info("[TARGET] Starting Cheerio-based DOM parsing...");
    const $ = cheerio.load(html);

    const presentationDivs = $('div[role="presentation"]');
    logger.info(
      `[INFO] Found ${presentationDivs.length} div[role="presentation"] elements`,
    );

    if (presentationDivs.length < 2) {
      logger.info(
        '[WARNING] Less than 2 div[role="presentation"] elements found',
      );
      return [];
    }

    const dataGridContent = $(presentationDivs[1]);
    logger.info('[SUCCESS] Located second div[role="presentation"] element');

    const rows = dataGridContent.find('div[role="row"]');
    logger.info(`[INFO] Found ${rows.length} DataGrid rows`);

    const announcements: NLobbyAnnouncement[] = [];

    rows.each((index: number, rowElement) => {
      try {
        const $row = $(rowElement);
        const rowId = $row.attr("data-id");

        if (!rowId) {
          return;
        }

        const cells = $row.find('div[role="gridcell"]');

        let title = "";
        let category = "";
        let publishedAt = new Date();
        let isImportant = false;
        let isUnread: boolean | undefined;
        let url = "";

        cells.each((_cellIndex: number, cellElement) => {
          const $cell = $(cellElement);
          const field = $cell.attr("data-field");

          switch (field) {
            case "title": {
              const link = $cell.find("a");
              if (link.length > 0) {
                const hrefUrl = link.attr("href");
                if (hrefUrl && hrefUrl.startsWith("/news/")) {
                  url = `${CONFIG.nlobby.baseUrl}${hrefUrl}`;
                } else {
                  url = `${CONFIG.nlobby.baseUrl}/news/${rowId}`;
                }
                const titleSpan = link.find("span");
                title =
                  titleSpan.length > 0
                    ? titleSpan.text().trim()
                    : link.text().trim();
              } else {
                title = $cell.text().trim();
                url = `${CONFIG.nlobby.baseUrl}/news/${rowId}`;
              }
              break;
            }

            case "menuName":
              category = $cell.text().trim();
              break;

            case "isImportant": {
              isImportant =
                $cell.text().trim().length > 0 || $cell.find("*").length > 0;
              break;
            }

            case "isUnread": {
              const unreadText = $cell.text().trim();
              isUnread =
                unreadText.includes("未読") ||
                (unreadText.length > 0 && !unreadText.includes("既読"));
              break;
            }

            case "publishedAt": {
              const dateText = $cell.text().trim();
              if (dateText) {
                const parsedDate = new Date(dateText.replace(/\//g, "-"));
                if (!isNaN(parsedDate.getTime())) {
                  publishedAt = parsedDate;
                }
              }
              break;
            }
          }
        });

        if (title) {
          const finalUrl = url || `${CONFIG.nlobby.baseUrl}/news/${rowId}`;

          const announcement: NLobbyAnnouncement = {
            id: rowId,
            title,
            content: "",
            publishedAt,
            category: category || "General",
            priority: isImportant ? "high" : "medium",
            targetAudience: ["student"],
            url: finalUrl,
            menuName: category,
            isImportant,
            isUnread,
          };

          announcements.push(announcement);
        }
      } catch (rowError) {
        logger.error(
          `[ERROR] Error parsing row ${index}:`,
          rowError instanceof Error ? rowError.message : "Unknown error",
        );
      }
    });

    logger.info(
      `[TARGET] Cheerio parsing completed: ${announcements.length} news items extracted`,
    );
    return announcements;
  } catch (error) {
    logger.error(
      "[ERROR] Cheerio parsing failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return [];
  }
}

function parseAnnouncementsFromNewsLinks(html: string): NLobbyAnnouncement[] {
  try {
    const $ = cheerio.load(html);
    const announcements: NLobbyAnnouncement[] = [];
    const seenIds = new Set<string>();

    $('a[href^="/news/"]').each((_index: number, element) => {
      const $link = $(element);
      const href = $link.attr("href");
      if (!href) {
        return;
      }

      const matched = href.match(/^\/news\/([^/?#]+)/);
      const newsId = matched?.[1];
      if (!newsId || seenIds.has(newsId)) {
        return;
      }

      const title = $link.text().replace(/\s+/g, " ").trim();
      if (!title || title.length < 2) {
        return;
      }

      seenIds.add(newsId);
      announcements.push({
        id: newsId,
        title,
        content: "",
        publishedAt: new Date(),
        category: "General",
        priority: "medium",
        targetAudience: ["student"],
        url: `${CONFIG.nlobby.baseUrl}/news/${newsId}`,
        isImportant: false,
      });
    });

    if (announcements.length > 0) {
      logger.info(
        `[TARGET] Anchor fallback extracted ${announcements.length} news links`,
      );
    }

    return announcements;
  } catch (error) {
    logger.error(
      "[ERROR] Anchor-based news parsing failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return [];
  }
}

function parseNewsFromRawHtmlFragments(html: string): NLobbyAnnouncement[] {
  const decodedHtml = html.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  const marker = '"news":[';
  let cursor = 0;
  const candidates: unknown[][] = [];

  while (cursor < decodedHtml.length) {
    const markerIndex = decodedHtml.indexOf(marker, cursor);
    if (markerIndex === -1) {
      break;
    }

    const arrayStart = markerIndex + marker.length - 1;
    const arrayEnd = findJsonEnd(decodedHtml, arrayStart);
    if (arrayEnd !== -1) {
      const rawArray = decodedHtml.slice(arrayStart, arrayEnd + 1);
      try {
        const parsed = JSON.parse(rawArray);
        if (Array.isArray(parsed) && parsed.length > 0) {
          candidates.push(parsed);
        }
      } catch {
        // Continue scanning other candidates
      }
      cursor = arrayEnd + 1;
    } else {
      break;
    }
  }

  if (candidates.length === 0) {
    return [];
  }

  candidates.sort((a, b) => b.length - a.length);
  const best = candidates[0];
  logger.info(
    `[TARGET] Raw HTML fallback found news array candidates: ${candidates.length} (using length=${best.length})`,
  );

  return transformNewsToAnnouncements(best);
}

function parseFlightAnnouncements(html: string): NLobbyAnnouncement[] {
  for (const payload of extractNextFPushPayloads(html)) {
    try {
      const pushData = JSON.parse(payload);
      const data = pushData[1];
      if (typeof data === "string") {
        const prefix = data.match(/^(\d+):(.*)/);
        try {
          const value = JSON.parse(prefix ? prefix[2] : data);
          if (prefix && Array.isArray(value)) {
            for (const component of value) {
              if (!Array.isArray(component)) continue;
              const news = component[3]?.news;
              if (!Array.isArray(news)) continue;
              const first = news[0];
              if (first && (first.id || first.title || first.microCmsId)) {
                return transformNewsToAnnouncements(news);
              }
            }
          } else if (!prefix) {
            const found = searchForNewsInData(value);
            if (found.length) return transformNewsToAnnouncements(found);
          }
        } catch {
          // Non-JSON flight chunks may still carry data in other fields.
        }
      }
      const direct = searchForNewsInData(pushData);
      if (direct.length) return transformNewsToAnnouncements(direct);
    } catch {
      // A malformed chunk does not invalidate the other chunks.
    }
  }
  return [];
}

export function parseNewsFromHtml(html: string): NLobbyAnnouncement[] {
  try {
    for (const parse of [
      parseFlightAnnouncements,
      parseAnnouncementsWithCheerio,
      parseAnnouncementsFromNewsLinks,
      parseNewsFromRawHtmlFragments,
    ]) {
      const items = parse(html);
      if (items.length) return items;
    }

    // __NEXT_DATA__ fallback
    const nextDataMatches = [
      html.match(/window\.__NEXT_DATA__\s*=\s*({.*?})\s*(?:;|<\/script>)/s),
      html.match(/<script id="__NEXT_DATA__"[^>]*>([^<]*)<\/script>/s),
    ];

    for (const nextDataMatch of nextDataMatches) {
      if (nextDataMatch) {
        try {
          const jsonData = nextDataMatch[1] || nextDataMatch[0];
          const nextData = JSON.parse(jsonData);
          const foundNews = searchForNewsInData(nextData, "__NEXT_DATA__");
          if (foundNews && foundNews.length > 0) {
            return transformNewsToAnnouncements(foundNews);
          }
        } catch {
          // continue
        }
      }
    }
  } catch (error) {
    logger.error("[ERROR] Error parsing news from HTML:", error);
  }

  return [];
}
