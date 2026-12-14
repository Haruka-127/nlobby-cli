import * as cheerio from "cheerio";
import type { SchoolingPageData, SchoolingSession } from "../../types.js";

export function extractEntryIdFromDetailUrl(
  detailUrl?: string,
): string | undefined {
  if (!detailUrl) return undefined;
  const match = detailUrl.match(/entryId=(\d+)/i);
  return match?.[1];
}

const HEADER_ALIASES: Record<string, keyof SchoolingSession> = {
  科目: "subjectName",
  教科: "subjectName",
  科目名: "subjectName",
  日程: "date",
  日時: "date",
  開催日: "date",
  日付: "date",
  時間: "time",
  会場: "location",
  場所: "location",
  教室: "location",
  出欠: "attendanceStatus",
  出席: "attendanceStatus",
  状態: "status",
  ステータス: "status",
  実施回: "sessionNumber",
  回: "sessionNumber",
  備考: "notes",
};

function normalizeHeader(header: string): string {
  return header.replace(/\s+/g, "").trim();
}

function mapHeaderToField(header: string): keyof SchoolingSession | null {
  const normalized = normalizeHeader(header);
  if (HEADER_ALIASES[normalized]) {
    return HEADER_ALIASES[normalized];
  }

  for (const [alias, field] of Object.entries(HEADER_ALIASES)) {
    if (normalized.includes(alias)) {
      return field;
    }
  }

  return null;
}

function assignSessionField(
  session: SchoolingSession,
  field: keyof SchoolingSession,
  value: string,
): void {
  if (!value) return;

  if (field === "subjectName" && !session.subjectName) {
    session.subjectName = value;
  } else if (field === "date" && !session.date) {
    session.date = value;
  } else if (field === "time" && !session.time) {
    session.time = value;
  } else if (field === "location" && !session.location) {
    session.location = value;
  } else if (field === "attendanceStatus" && !session.attendanceStatus) {
    session.attendanceStatus = value;
  } else if (field === "status" && !session.status) {
    session.status = value;
  } else if (field === "sessionNumber" && !session.sessionNumber) {
    session.sessionNumber = value;
  } else if (field === "notes" && !session.notes) {
    session.notes = value;
  }
}

function buildSessionFromCells(
  cells: string[],
  headers: string[],
): SchoolingSession | null {
  const nonEmptyCells = cells.filter((cell) => cell.trim().length > 0);
  if (nonEmptyCells.length === 0) {
    return null;
  }

  const session: SchoolingSession = {
    rawText: nonEmptyCells.join(" | "),
  };

  if (headers.length > 0) {
    for (let i = 0; i < cells.length; i++) {
      const header = headers[i] ?? "";
      const field = mapHeaderToField(header);
      if (field) {
        assignSessionField(session, field, cells[i]?.trim() ?? "");
      }
    }
  }

  if (!session.subjectName && cells[0]) {
    session.subjectName = cells[0].trim();
  }
  if (!session.date && cells[1]) {
    session.date = cells[1].trim();
  }
  if (!session.location && cells[2]) {
    session.location = cells[2].trim();
  }
  if (!session.attendanceStatus && cells[3]) {
    session.attendanceStatus = cells[3].trim();
  }

  return session;
}

function parseSchoolingTables($: cheerio.CheerioAPI): SchoolingSession[] {
  const root = $("#main").length > 0 ? $("#main") : $("body");
  const sessions: SchoolingSession[] = [];

  root.find("table").each((_, table) => {
    const $table = $(table);
    const headers: string[] = [];

    $table.find("thead th").each((_, cell) => {
      headers.push($(cell).text().replace(/\s+/g, " ").trim());
    });

    if (headers.length === 0) {
      const firstRow = $table.find("tr").first();
      const firstRowCells = firstRow.find("th, td");
      const looksLikeHeader = firstRow.find("th").length > 0;

      if (looksLikeHeader) {
        firstRowCells.each((_, cell) => {
          headers.push($(cell).text().replace(/\s+/g, " ").trim());
        });
      }
    }

    const rows = $table.find("tbody tr").length
      ? $table.find("tbody tr")
      : $table.find("tr");

    rows.each((rowIndex, row) => {
      if (
        rowIndex === 0 &&
        headers.length > 0 &&
        $(row).find("th").length > 0
      ) {
        return;
      }

      const cells: string[] = [];
      $(row)
        .find("td, th")
        .each((_, cell) => {
          cells.push($(cell).text().replace(/\s+/g, " ").trim());
        });

      const session = buildSessionFromCells(cells, headers);
      if (session) {
        const detailLink = $(row).find('a[href*="schooling"]').attr("href");
        if (detailLink) {
          session.detailUrl = detailLink;
        }
        sessions.push(session);
      }
    });
  });

  return sessions;
}

function findBadgeValueInCard(
  $: cheerio.CheerioAPI,
  $card: ReturnType<cheerio.CheerioAPI>,
  label: string,
): string | undefined {
  let value: string | undefined;

  $card.find(".generic-badge").each((_, badge) => {
    const $badge = $(badge);
    if ($badge.text().replace(/\s+/g, "").trim() !== label) {
      return;
    }

    const $row = $badge.closest(".row");
    const text = $row
      .find(".col-9 span, .col-md-10 span, .col-9, .col-md-10")
      .last()
      .text()
      .replace(/\s+/g, " ")
      .trim();

    if (text) {
      value = text;
    }
  });

  return value;
}

function parseSchoolingCards($: cheerio.CheerioAPI): SchoolingSession[] {
  const root = $("#main").length > 0 ? $("#main") : $("body");
  const sessions: SchoolingSession[] = [];

  root.find(".card").each((_, card) => {
    const $card = $(card);
    if ($card.hasClass("alert-success") || $card.hasClass("alert-info")) {
      return;
    }

    const $body = $card.find(".card-body").first();
    const title = $body.find("h5").first().text().replace(/\s+/g, " ").trim();
    if (!title) {
      return;
    }

    const date = findBadgeValueInCard($, $body, "実施期間");
    const location = findBadgeValueInCard($, $body, "会場");
    const status = $body
      .find(".pill")
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim();

    const detailHref = $body.find('a[href*="schooling/detail"]').attr("href");
    const detailUrl = detailHref
      ? detailHref.replace(/&amp;/g, "&")
      : undefined;
    const entryId = extractEntryIdFromDetailUrl(detailUrl);

    const session: SchoolingSession = {
      entryId,
      subjectName: title,
      date,
      location,
      status: status || undefined,
      attendanceStatus: status || undefined,
      detailUrl,
      rawText: [title, date, location, status].filter(Boolean).join(" | "),
    };

    sessions.push(session);
  });

  return sessions;
}

function parseSchoolingListItems($: cheerio.CheerioAPI): SchoolingSession[] {
  const root = $("#main").length > 0 ? $("#main") : $("body");
  const sessions: SchoolingSession[] = [];

  root.find("li, .MuiListItem-root, [class*='ListItem']").each((_, item) => {
    const text = $(item).text().replace(/\s+/g, " ").trim();
    if (
      text.length < 4 ||
      !/スクーリング|schooling|出席|会場|科目/u.test(text)
    ) {
      return;
    }

    sessions.push({
      rawText: text,
      detailUrl: $(item).find('a[href*="schooling"]').attr("href"),
    });
  });

  return sessions;
}

function extractSchoolingSummary(
  $: cheerio.CheerioAPI,
): SchoolingPageData["summary"] {
  const text = ($("#main").length > 0 ? $("#main") : $("body"))
    .text()
    .replace(/\s+/g, " ");

  const summary: SchoolingPageData["summary"] = {};

  const necessaryMatch = text.match(/必要回数\s*[:：]?\s*(\d+)/u);
  if (necessaryMatch) {
    summary.necessaryCount = Number(necessaryMatch[1]);
  }

  const attendanceMatch = text.match(/出席回数\s*[:：]?\s*(\d+)/u);
  if (attendanceMatch) {
    summary.attendanceCount = Number(attendanceMatch[1]);
  }

  const entryMatch = text.match(/登録回数\s*[:：]?\s*(\d+)/u);
  if (entryMatch) {
    summary.entryCount = Number(entryMatch[1]);
  }

  const remainingMatch = text.match(/残り\s*(\d+)\s*回/u);
  if (remainingMatch) {
    summary.remainingCount = Number(remainingMatch[1]);
  }

  return Object.keys(summary).length > 0 ? summary : undefined;
}

export function parseSchoolingHtml(html: string): {
  sessions: SchoolingSession[];
  summary?: SchoolingPageData["summary"];
} {
  const $ = cheerio.load(html);
  let sessions = parseSchoolingCards($);
  if (!sessions.length) sessions = parseSchoolingTables($);
  if (!sessions.length) sessions = parseSchoolingListItems($);
  const summary = extractSchoolingSummary($);
  if (
    !sessions.length &&
    summary?.entryCount !== 0 &&
    !/(?:スクーリング|申し込み|申込|登録|予定|該当).{0,24}(?:ありません|ございません|なし|0件)/.test(
      $.text(),
    )
  ) {
    throw new Error(
      "Schooling schedule unavailable. No recognizable entries or explicit empty-state message.",
    );
  }
  return { sessions, summary };
}
