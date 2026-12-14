import * as cheerio from "cheerio";
import { CONFIG } from "../../config.js";
import { logger } from "../../logger.js";
import { extractNextFPushPayloads, findJsonEnd } from "./json.js";
import type { NLobbyNewsDetail, NewsData } from "../../types.js";

function decodeHtmlContent(content: string): string {
  if (!content) return "";
  try {
    return content
      .replace(/\\u003c/g, "<")
      .replace(/\\u003e/g, ">")
      .replace(/\\u0026/g, "&")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\");
  } catch {
    return content;
  }
}

function normalizeDetailDescription(value: string): string {
  const trimmed = value.trim();
  // Next.js flight reference placeholder (e.g. "$2a")
  if (/^\$[a-z0-9]+$/i.test(trimmed)) {
    return "";
  }
  return trimmed;
}

function extractNewsDetailBodyFromDom(html: string): string {
  try {
    const $ = cheerio.load(html);
    const lines = $("p.MuiTypography-body1")
      .toArray()
      .map((el) => $(el).text().replace(/\s+/g, " ").trim())
      .filter((text) => text.length > 0);

    if (lines.length === 0) {
      return "";
    }

    return lines.join("\n");
  } catch {
    return "";
  }
}

function buildPdfViewerUrl(
  rawHref: string,
  downloadFileName: string,
  newsId: string,
): string {
  let normalizedPath = rawHref.replace(/^\/+/, "");
  if (rawHref.startsWith("http")) {
    try {
      const parsed = new URL(rawHref);
      if (parsed.pathname.startsWith("/pdf-viewer/")) {
        return rawHref;
      }
      normalizedPath = parsed.pathname.replace(/^\/+/, "");
    } catch {
      return rawHref;
    }
  }

  const encodedPath = encodeURIComponent(normalizedPath);
  const encodedName = encodeURIComponent(downloadFileName);
  const encodedNewsId = encodeURIComponent(newsId);
  return `${CONFIG.nlobby.baseUrl}/pdf-viewer/${encodedPath}?df=${encodedName}&dcrt=news&cid=${encodedNewsId}`;
}

function normalizeNewsAttachments(
  attachments: Array<{
    href: string;
    fileName: string;
    downloadFileName: string;
  }>,
  newsId: string,
): Array<{ href: string; fileName: string; downloadFileName: string }> {
  return attachments.map((attachment) => ({
    ...attachment,
    href: buildPdfViewerUrl(
      attachment.href,
      attachment.downloadFileName || attachment.fileName,
      newsId,
    ),
  }));
}

function searchForNewsDataInObject(
  obj: unknown,
  path: string = "",
): NewsData | null {
  if (!obj || typeof obj !== "object") return null;

  const objRecord = obj as Record<string, unknown>;

  if (
    objRecord.id &&
    objRecord.title &&
    (objRecord.publishedAt || objRecord.description || objRecord.menuName)
  ) {
    logger.info(`[INFO] Found news object at path: ${path}`);
    return obj as NewsData;
  }

  if (objRecord.news && typeof objRecord.news === "object") {
    logger.info(`[INFO] Found news property at path: ${path}.news`);
    return objRecord.news as NewsData;
  }

  for (const [key, value] of Object.entries(objRecord)) {
    if (value && typeof value === "object") {
      const searchPath = path ? `${path}.${key}` : key;
      const found = searchForNewsDataInObject(value, searchPath);
      if (found) return found;
    }
  }

  return null;
}

function parseFlightDetail(
  html: string,
  newsId: string,
): NLobbyNewsDetail | null {
  try {
    const nextFPushPayloads = extractNextFPushPayloads(html);

    if (nextFPushPayloads.length === 0) {
      return null;
    }

    let newsData: NewsData | null = null;
    let contentData: string = "";
    const contentReferences: Map<string, string> = new Map();

    for (let i = 0; i < nextFPushPayloads.length; i++) {
      try {
        const pushData = JSON.parse(nextFPushPayloads[i]);

        if (
          pushData.length >= 2 &&
          typeof pushData[1] === "string" &&
          pushData[1].match(/^\d+:T\d+,?$/)
        ) {
          const refKey = pushData[1].replace(/,$/, "");

          if (i + 1 < nextFPushPayloads.length) {
            const nextPushData = JSON.parse(nextFPushPayloads[i + 1]);
            if (
              nextPushData.length >= 2 &&
              typeof nextPushData[1] === "string"
            ) {
              contentReferences.set(refKey, nextPushData[1]);
            }
          }
          continue;
        }

        if (pushData.length >= 2 && typeof pushData[1] === "string") {
          const stringData = pushData[1];

          const prefixMatch = stringData.match(/^(\d+):(.*)/);
          if (prefixMatch) {
            try {
              const actualJsonString = prefixMatch[2];
              const parsedContent = JSON.parse(actualJsonString);

              const foundNewsData = searchForNewsDataInObject(parsedContent);
              if (foundNewsData) {
                newsData = foundNewsData;
              }
            } catch {
              // continue
            }
          }
        }
      } catch {
        // continue
      }
    }

    if (!newsData) {
      return null;
    }

    if (newsData.description) {
      for (const [refKey, content] of contentReferences) {
        if (newsData.description.includes(refKey)) {
          contentData = content;
          break;
        }
      }
    }

    if (!contentData && contentReferences.size > 0) {
      contentData = Array.from(contentReferences.values())[0];
    }

    const newsDetail: NLobbyNewsDetail = {
      id: newsData.id || newsId,
      microCmsId: newsData.microCmsId,
      title: newsData.title || "No Title",
      content: decodeHtmlContent(contentData) || newsData.description || "",
      description: newsData.description,
      publishedAt: newsData.publishedAt
        ? new Date(newsData.publishedAt)
        : new Date(),
      menuName: newsData.menuName || [],
      isImportant: newsData.isImportant || false,
      isByMentor: newsData.isByMentor || false,
      attachments: normalizeNewsAttachments(newsData.attachments || [], newsId),
      relatedEvents: newsData.relatedEvents || [],
      targetUserQueryId: newsData.targetUserQueryId,
      url: `${CONFIG.nlobby.baseUrl}/news/${newsId}`,
    };

    return newsDetail;
  } catch (error) {
    logger.error("[ERROR] Error parsing news detail from HTML:", error);
    return null;
  }
}

function parseDocumentDetail(
  parsedDetail: Record<string, unknown>,
  newsId: string,
  html?: string,
) {
  const header =
    parsedDetail.header && typeof parsedDetail.header === "object"
      ? (parsedDetail.header as Record<string, unknown>)
      : {};
  const documentTable =
    parsedDetail.documentTable && typeof parsedDetail.documentTable === "object"
      ? (parsedDetail.documentTable as Record<string, unknown>)
      : {};

  const publishedAtText =
    typeof header.publishedAt === "string" ? header.publishedAt : "";
  const normalizedPublishedAt = publishedAtText
    .replace(/年|月/g, "-")
    .replace(/日/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const publishedAt =
    normalizedPublishedAt.length > 0
      ? new Date(normalizedPublishedAt)
      : new Date();
  const safePublishedAt = isNaN(publishedAt.getTime())
    ? new Date()
    : publishedAt;

  const rawDescription =
    typeof parsedDetail.description === "string"
      ? parsedDetail.description
      : "";

  const decoded = decodeHtmlContent(rawDescription);
  const description =
    html === undefined
      ? decoded
      : normalizeDetailDescription(decoded) ||
        extractNewsDetailBodyFromDom(html);
  const title =
    typeof header.title === "string"
      ? header.title
      : typeof parsedDetail.title === "string"
        ? parsedDetail.title
        : "No Title";
  const downloadItems = Array.isArray(documentTable.downloadItems)
    ? (documentTable.downloadItems as Array<Record<string, unknown>>)
    : [];
  const score =
    (title !== "No Title" ? 2 : 0) +
    (description.length > 3 ? 2 : 0) +
    (downloadItems.length > 0 ? 1 : 0);

  const attachments = downloadItems.flatMap((item) => {
    const { href, fileName, downloadFileName } = item;
    if (
      typeof href !== "string" ||
      !href ||
      typeof fileName !== "string" ||
      !fileName
    )
      return [];
    return [
      {
        href: href.startsWith("http")
          ? href
          : `${CONFIG.nlobby.baseUrl}/${href}`,
        fileName,
        downloadFileName:
          typeof downloadFileName === "string" ? downloadFileName : fileName,
      },
    ];
  });
  const detail: NLobbyNewsDetail = {
    id: newsId,
    title,
    content: description,
    description,
    publishedAt: safePublishedAt,
    menuName: [],
    isImportant: Boolean(header.isImportant),
    isByMentor: Boolean(header.isByMentor),
    attachments: normalizeNewsAttachments(attachments, newsId),
    relatedEvents: [],
    url: `${CONFIG.nlobby.baseUrl}/news/${newsId}`,
  };

  return { detail, score };
}

function parseNewsDetailFromRawHtml(
  html: string,
  newsId: string,
): NLobbyNewsDetail | null {
  try {
    const decodedHtml = html.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    const detailObjectStartToken = `{"newsId":"${newsId}"`;
    let searchPos = 0;
    let bestDetail: NLobbyNewsDetail | null = null;
    let bestScore = -1;
    while (searchPos < decodedHtml.length) {
      const detailObjectStart = decodedHtml.indexOf(
        detailObjectStartToken,
        searchPos,
      );
      if (detailObjectStart === -1) {
        break;
      }

      const objectEnd = findJsonEnd(decodedHtml, detailObjectStart);
      if (objectEnd === -1) break;
      const rawDetailObject = decodedHtml.slice(
        detailObjectStart,
        objectEnd + 1,
      );
      try {
        const parsedDetail = JSON.parse(rawDetailObject) as Record<
          string,
          unknown
        >;

        const { detail, score } = parseDocumentDetail(
          parsedDetail,
          newsId,
          html,
        );
        if (score > bestScore) {
          bestScore = score;
          bestDetail = detail;
        }
      } catch {
        // try next match
      }
      searchPos = objectEnd + 1;
    }
    if (bestDetail) {
      return bestDetail;
    }

    const idTokens = [`"id":"${newsId}"`, `"newsId":"${newsId}"`];
    const idIndex = Math.max(
      ...idTokens.map((token) => decodedHtml.indexOf(token)),
    );
    if (idIndex === -1) {
      return null;
    }

    let objectStart = -1;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = idIndex; i >= 0; i--) {
      const ch = decodedHtml[i];
      if (inString) {
        if (escaped) {
          escaped = false;
          continue;
        }
        if (ch === "\\") {
          escaped = true;
          continue;
        }
        if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === "}") {
        depth++;
      } else if (ch === "{") {
        if (depth === 0) {
          objectStart = i;
          break;
        }
        depth--;
      }
    }
    if (objectStart === -1) {
      return null;
    }

    const objectEnd = findJsonEnd(decodedHtml, objectStart);
    if (objectEnd === -1) {
      return null;
    }

    const rawObject = decodedHtml.slice(objectStart, objectEnd + 1);
    const parsedObject = JSON.parse(rawObject) as Record<string, unknown>;

    if ("header" in parsedObject || "newsId" in parsedObject) {
      return parseDocumentDetail(parsedObject, newsId).detail;
    }

    const newsData = parsedObject as NewsData;
    const description = normalizeDetailDescription(
      typeof newsData.description === "string" ? newsData.description : "",
    );
    const content =
      normalizeDetailDescription(decodeHtmlContent(description)) ||
      extractNewsDetailBodyFromDom(html);

    return {
      id: newsData.id || newsId,
      microCmsId: newsData.microCmsId,
      title: newsData.title || "No Title",
      content: content || description || "",
      description,
      publishedAt: newsData.publishedAt
        ? new Date(newsData.publishedAt)
        : new Date(),
      menuName: Array.isArray(newsData.menuName) ? newsData.menuName : [],
      isImportant: Boolean(newsData.isImportant),
      isByMentor: Boolean(newsData.isByMentor),
      attachments: normalizeNewsAttachments(newsData.attachments || [], newsId),
      relatedEvents: newsData.relatedEvents || [],
      targetUserQueryId: newsData.targetUserQueryId,
      url: `${CONFIG.nlobby.baseUrl}/news/${newsId}`,
    };
  } catch {
    return null;
  }
}

export function parseNewsDetailFromHtml(
  html: string,
  newsId: string,
): NLobbyNewsDetail | null {
  return (
    parseFlightDetail(html, newsId) ?? parseNewsDetailFromRawHtml(html, newsId)
  );
}
