import { load } from "cheerio";
import type { ApiContext } from "./context.js";
import { logger } from "../logger.js";
import { loadPortalPage } from "./secure-portal.js";
import {
  extractSearchFormToken,
  parseDesignatedSchoolHtml,
} from "./parsers/designated-school.js";
import type {
  DesignatedSchoolPageData,
  DesignatedSchoolSearchOptions,
} from "../types.js";
export { parseDesignatedSchoolHtml };

const DESIGNATED_SCHOOL_INDEX_PATH = "/mypage/designated_school/index";

function hasSearchOptions(options?: DesignatedSchoolSearchOptions): boolean {
  if (!options) return false;
  return (
    (options.prefectures?.length ?? 0) > 0 ||
    (options.schoolTypes?.length ?? 0) > 0 ||
    !!options.schoolName ||
    !!options.facultyName ||
    !!options.freeword ||
    !!options.selectionDeadlineBefore ||
    (options.page != null && options.page > 1)
  );
}

export function buildDesignatedSchoolPath(
  options?: DesignatedSchoolSearchOptions,
  formToken?: string,
): string {
  if (!options && !formToken) {
    return DESIGNATED_SCHOOL_INDEX_PATH;
  }

  const params = new URLSearchParams();

  for (const prefecture of options?.prefectures ?? []) {
    params.append("p", String(prefecture));
  }
  for (const schoolType of options?.schoolTypes ?? []) {
    params.append("t", String(schoolType));
  }
  if (options?.schoolName) {
    params.set("sn", options.schoolName);
    params.set("sne", options.schoolNameExact ? "true" : "false");
  }
  if (options?.facultyName) {
    params.set("fn", options.facultyName);
    params.set("fne", options.facultyNameExact ? "true" : "false");
  }
  if (options?.freeword) {
    params.set("fw", options.freeword);
    params.set("fwe", options.freewordExact ? "true" : "false");
  }
  if (options?.selectionDeadlineBefore) {
    params.set("d", options.selectionDeadlineBefore);
  }
  if (options?.page && options.page > 1) {
    params.set("page", String(options.page));
  }
  if (formToken) {
    params.set("_", formToken);
  }

  const query = params.toString();
  return query
    ? `${DESIGNATED_SCHOOL_INDEX_PATH}?${query}`
    : DESIGNATED_SCHOOL_INDEX_PATH;
}

async function fetchDesignatedSchoolPage(
  ctx: ApiContext,
  options?: DesignatedSchoolSearchOptions,
) {
  let formToken: string | undefined;
  if (hasSearchOptions(options)) {
    const bootstrap = await loadPortalPage(ctx, DESIGNATED_SCHOOL_INDEX_PATH);
    formToken = extractSearchFormToken(load(bootstrap.html));
  }
  return loadPortalPage(ctx, buildDesignatedSchoolPath(options, formToken));
}

export async function getDesignatedSchool(
  ctx: ApiContext,
  options?: DesignatedSchoolSearchOptions,
): Promise<DesignatedSchoolPageData> {
  logger.info("[INFO] Fetching designated school page from secure portal...");

  const { html, finalUrl, portal } = await fetchDesignatedSchoolPage(
    ctx,
    options,
  );
  const parsed = parseDesignatedSchoolHtml(html, portal.secureHost);

  logger.info(
    `[SUCCESS] Parsed ${parsed.entries.length} designated school entries (total: ${parsed.totalCount ?? "unknown"})`,
  );

  return {
    studentNo: portal.studentNo,
    secureHost: portal.secureHost,
    callbackUrl: portal.callbackUrl,
    targetUrl: portal.targetUrl,
    finalUrl,
    intro: parsed.intro,
    totalCount: parsed.totalCount,
    currentPage: parsed.currentPage,
    totalPages: parsed.totalPages,
    entries: parsed.entries,
    searchFormToken: parsed.searchFormToken,
  };
}

export async function getDesignatedSchoolPageHtml(
  ctx: ApiContext,
  options?: DesignatedSchoolSearchOptions,
): Promise<string> {
  const { html } = await fetchDesignatedSchoolPage(ctx, options);
  return html;
}
