import * as cheerio from "cheerio";
import type {
  SchoolingEntryDetail,
  SchoolingDetailField,
  SchoolingScheduleRow,
  SchoolingAttachment,
} from "../../types.js";

export function buildSchoolingDetailPath(entryId: string): string {
  return `/mypage/schooling/detail?entryId=${encodeURIComponent(entryId)}&ref=sctop`;
}

function extractLabeledFields(
  $: cheerio.CheerioAPI,
  $root: ReturnType<cheerio.CheerioAPI>,
): SchoolingDetailField[] {
  const fields: SchoolingDetailField[] = [];
  const seen = new Set<string>();

  $root.find(".generic-badge").each((_, badge) => {
    const $badge = $(badge);
    const label = $badge.text().replace(/\s+/g, " ").trim();
    if (!label) return;

    const $row = $badge.closest(".row");
    const value = $row
      .find(".col-9 span, .col-md-10 span, .col-9, .col-md-10")
      .last()
      .text()
      .replace(/\s+/g, " ")
      .trim();

    if (!value) return;

    const key = `${label}::${value}`;
    if (seen.has(key)) return;
    seen.add(key);
    fields.push({ label, value });
  });

  $root.find("dl").each((_, dl) => {
    const $dl = $(dl);
    $dl.find("dt").each((_, dt) => {
      const label = $(dt).text().replace(/\s+/g, " ").trim();
      const value = $(dt).next("dd").text().replace(/\s+/g, " ").trim();
      if (!label || !value) return;
      const key = `${label}::${value}`;
      if (seen.has(key)) return;
      seen.add(key);
      fields.push({ label, value });
    });
  });

  return fields;
}

function extractBoldDarkFields(
  $: cheerio.CheerioAPI,
  $root: ReturnType<cheerio.CheerioAPI>,
): SchoolingDetailField[] {
  const fields: SchoolingDetailField[] = [];

  $root.find(".bold-dark").each((_, labelEl) => {
    const label = $(labelEl).text().replace(/\s+/g, " ").trim();
    if (!label) return;

    const valueParts: string[] = [];
    let $cursor = $(labelEl).next();

    while ($cursor.length > 0) {
      const tagName = ($cursor.prop("tagName") || "").toLowerCase();
      if (tagName === "hr" || $cursor.hasClass("bold-dark")) {
        break;
      }

      if ($cursor.is(".read-more-container")) {
        const description = $cursor
          .find("[data-entry-descriptions]")
          .text()
          .replace(/\s+/g, " ")
          .trim();
        if (description) {
          valueParts.push(description);
        }
      } else {
        const text = $cursor.text().replace(/\s+/g, " ").trim();
        if (text) {
          valueParts.push(text);
        }
      }

      $cursor = $cursor.next();
    }

    const value = valueParts.join("\n").trim();
    if (value && label !== "添付ファイル") {
      fields.push({ label, value });
    }
  });

  return fields;
}

function extractSchoolingAttachments(
  $: cheerio.CheerioAPI,
  $root: ReturnType<cheerio.CheerioAPI>,
): SchoolingAttachment[] {
  const attachments: SchoolingAttachment[] = [];

  $root.find("a.schooling-file-link").each((_, link) => {
    const $link = $(link);
    const fileId = $link.attr("data-file-id")?.trim();
    if (!fileId) return;

    attachments.push({
      fileId,
      fileName:
        $link.attr("data-file-name")?.trim() ||
        $link.text().replace(/\s+/g, " ").trim(),
    });
  });

  return attachments;
}

function extractScheduleRows(
  $: cheerio.CheerioAPI,
  root: ReturnType<cheerio.CheerioAPI>,
): SchoolingScheduleRow[] {
  const rows: SchoolingScheduleRow[] = [];

  root.find("table").each((_, table) => {
    const $table = $(table);
    const tableRows = $table.find("tbody tr").length
      ? $table.find("tbody tr")
      : $table.find("tr");

    tableRows.each((rowIndex, row) => {
      const cells: string[] = [];
      $(row)
        .find("td, th")
        .each((_, cell) => {
          cells.push($(cell).text().replace(/\s+/g, " ").trim());
        });

      if (cells.length === 0) return;
      if (rowIndex === 0 && $(row).find("th").length > 0) {
        return;
      }
      rows.push({ cells });
    });
  });

  return rows;
}

export function parseSchoolingDetailHtml(
  html: string,
  entryId: string,
): Omit<
  SchoolingEntryDetail,
  "studentNo" | "secureHost" | "callbackUrl" | "targetUrl" | "finalUrl"
> {
  const $ = cheerio.load(html);
  const root = $("#main").length > 0 ? $("#main") : $("body");

  const title =
    root
      .find(".card .card-body h5")
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim() ||
    root.find("h5").first().text().replace(/\s+/g, " ").trim() ||
    undefined;

  const status = root.find(".pill").first().text().replace(/\s+/g, " ").trim();

  const badgeFields = extractLabeledFields($, root);
  const boldDarkFields = extractBoldDarkFields($, root);
  const fields = [...badgeFields, ...boldDarkFields].filter(
    (field, index, all) => {
      const key = `${field.label}::${field.value}`;
      return (
        all.findIndex((item) => `${item.label}::${item.value}` === key) ===
        index
      );
    },
  );

  const descriptionField = fields.find((field) => field.label === "説明");
  const description = descriptionField?.value;
  const fieldsWithoutLongDescription = fields.filter(
    (field) => field.label !== "説明",
  );

  const attachments = extractSchoolingAttachments($, root);
  const scheduleRows = extractScheduleRows($, root);
  if (
    !fields.length &&
    !attachments.length &&
    !scheduleRows.length &&
    !status
  ) {
    throw new Error(
      "Schooling application detail unavailable or unrecognized.",
    );
  }

  return {
    entryId,
    title,
    status: status || undefined,
    fields: fieldsWithoutLongDescription,
    description,
    attachments: attachments.length > 0 ? attachments : undefined,
    scheduleRows: scheduleRows.length > 0 ? scheduleRows : undefined,
    detailUrl: buildSchoolingDetailPath(entryId),
  };
}
