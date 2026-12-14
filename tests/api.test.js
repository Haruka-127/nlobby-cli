import { jest } from "@jest/globals";
import { getNews, getNewsDetail, getUnreadNewsInfo } from "../src/api/news.js";
import { getScheduleByDate, createWeekDateRange } from "../src/api/schedule.js";
import { parseSchoolingHtml } from "../src/api/schooling.js";
import { assertPortalPage } from "../src/api/secure-portal.js";
import {
  buildDesignatedSchoolPath,
  parseDesignatedSchoolHtml,
} from "../src/api/designated-school.js";

function mockPage(data) {
  return {
    httpClient: {
      defaults: { headers: {} },
      get: jest.fn(async () => ({ status: 200, data, headers: {} })),
    },
    getCookieStatus: () => "",
  };
}

function flight(data) {
  const payload = JSON.stringify([1, "1:" + JSON.stringify(data)]);
  return "<script>self.__next_f.push(" + payload + ")</script>";
}

test("mentor news uses Next.js payloads before fallback links", async () => {
  const news = [{ id: "7", title: "Notice", publishedAt: "2026-01-10" }];
  const ctx = mockPage(
    flight([["$", "component", null, { news }]]) +
      '<a href="/news/8">Other</a>',
  );
  const items = await getNews(ctx, { tab: "mentor" });
  expect(ctx.httpClient.get.mock.calls[0][0]).toBe("/news?tab=mentor");
  expect(items).toMatchObject([{ id: "7", title: "Notice", isByMentor: true }]);
});

test("unread fallback combines counts, HTML links and missing articles", async () => {
  const ctx = mockPage('<a href="/news/42">Announcement</a>');
  ctx.trpcClient = {
    call: jest
      .fn()
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValueOnce({
        data: { totalCount: 2, topUnreadNewsIds: ["42", "43"] },
      }),
  };
  const info = await getUnreadNewsInfo(ctx);
  expect(info).toMatchObject({
    totalCount: 2,
    unreadNews: [
      { id: "42", title: "Announcement", isRead: false },
      { id: "43", title: "News #43", isRead: false },
    ],
  });
});

test.each([
  flight({ news: { id: "4", title: "Title", description: "Content" } }),
  JSON.stringify({
    newsId: "4",
    header: { title: "Title" },
    description: "Content",
  }),
])("news detail supports flight and raw HTML formats (%#)", async (html) => {
  expect(await getNewsDetail(mockPage(html), "4")).toMatchObject({
    id: "4",
    title: "Title",
    content: "Content",
  });
});

test("schedule distinguishes an explicit day, the default span and an explicit week", async () => {
  const ctx = mockPage({ result: { data: { gcal: [] } } });
  await getScheduleByDate(ctx, "2026-04-05");
  await getScheduleByDate(ctx);
  const ranges = ctx.httpClient.get.mock.calls.map(([, options]) =>
    JSON.parse(options.params.input),
  );
  const span = ({ from, to }) => {
    const day = (date) =>
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return (day(new Date(to)) - day(new Date(from))) / 86400000 + 1;
  };
  expect(ranges.map(span)).toEqual([1, 8]);
  expect(span(createWeekDateRange())).toBe(7);
});

test("schooling prefers cards to list items and extracts an entry ID", () => {
  const html =
    '<li>スクーリング</li><div class="card"><div class="card-body"><h5>英語</h5><a href="/mypage/schooling/detail?entryId=21&amp;ref=sctop">詳細</a></div></div>';
  expect(parseSchoolingHtml(html).sessions).toMatchObject([
    { entryId: "21", subjectName: "英語" },
  ]);
});

test("designated schools preserve repeated filters and page", () => {
  const path = buildDesignatedSchoolPath({
    prefectures: [13, 14],
    schoolTypes: [2],
    schoolName: "ABC",
    page: 2,
  });
  expect(path).toBe(
    "/mypage/designated_school/index?p=13&p=14&t=2&sn=ABC&sne=false&page=2",
  );
});

test("malformed flight chunks do not hide quoted brackets in later titles", async () => {
  const title = 'Reading ] "quotes" [ and {braces}';
  const html =
    "<script>self.__next_f.push([invalid])</script>" +
    flight([["$", "component", null, { news: [{ id: "9", title }] }]]);
  expect(await getNews(mockPage(html))).toMatchObject([{ id: "9", title }]);
});

test("raw detail prefers the complete article and normalizes its attachment", async () => {
  const detail = {
    newsId: "7",
    header: { title: "} Notice", isImportant: true },
    description: "$2a",
    documentTable: {
      downloadItems: [{ href: "docs/file.pdf", fileName: "file.pdf" }],
    },
  };
  const html =
    '{"newsId":"7"}' +
    JSON.stringify(detail) +
    '<p class="MuiTypography-body1">Body text</p>';
  const item = await getNewsDetail(mockPage(html), "7");
  expect(item).toMatchObject({
    title: "} Notice",
    isImportant: true,
    content: "Body text",
  });
  expect(item.attachments[0].href).toContain("/pdf-viewer/docs%2Ffile.pdf");
});

test("schooling falls back to table rows and keeps the summary", () => {
  const html =
    "<main id='main'>必要回数: 2<table><tr><th>科目</th><th>会場</th></tr><tr><td>国語</td><td>東京</td></tr></table></main>";
  expect(parseSchoolingHtml(html)).toMatchObject({
    sessions: [{ subjectName: "国語", location: "東京" }],
    summary: { necessaryCount: 2 },
  });
});

test("unrecognized schooling pages are not reported as zero results", () => {
  expect(() => parseSchoolingHtml("<main>unrecognized</main>")).toThrow(
    "unavailable",
  );
  expect(
    parseSchoolingHtml("<main>スクーリングの予定はありません</main>").sessions,
  ).toEqual([]);
});

test("designated school parser requires a real empty count or results", () => {
  const parse = (html) => parseDesignatedSchoolHtml(html, "school.example");
  expect(() => parse("<form>Sign in</form>")).toThrow("unavailable");
  expect(parse('<div class="count-number">0</div>')).toMatchObject({
    totalCount: 0,
    entries: [],
  });
  expect(() => parse('<div class="count-number">15</div>')).toThrow(
    "unavailable",
  );
  const card =
    '<div class="results"><div class="card"><div class="code-code">A01</div><div class="result-top"><h6>Demo</h6></div></div></div>';
  expect(parse(card).entries[0].code).toBe("A01");
});

test("portal redirects and HTTP errors cannot masquerade as an empty page", () => {
  const expected = new URL("https://school.example/mypage/schooling/top");
  expect(() =>
    assertPortalPage(expected, "https://school.example/login", 200),
  ).toThrow("sign-in");
  expect(() => assertPortalPage(expected, expected.href, 403)).toThrow("403");
  expect(() =>
    assertPortalPage(expected, expected.href + "?page=2", 200),
  ).not.toThrow();
});

test("unrecognized tRPC results fail separately from valid empty arrays", async () => {
  const { getNotificationMessages } = await import("../src/api/navigation.js");
  const ctx = {
    trpcClient: {
      call: jest
        .fn()
        .mockResolvedValueOnce({ data: { messages: [] } })
        .mockResolvedValueOnce({ data: { error: "unavailable" } }),
    },
  };
  expect(await getNotificationMessages(ctx)).toEqual([]);
  await expect(getNotificationMessages(ctx)).rejects.toThrow(
    "Unexpected list response",
  );
});
