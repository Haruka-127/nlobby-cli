import { jest } from "@jest/globals";
import { getNews, getUnreadNewsInfo, markNewsAsRead } from "../src/api/news.js";
import { checkExamDay } from "../src/api/exam.js";
import { newsModule } from "../src/mcp/tools/news.js";

function context(data, result) {
  return {
    getCookieStatus: () => "",
    httpClient: {
      defaults: { headers: {} },
      get: jest.fn(async () => ({ data, headers: {} })),
    },
    trpcClient: { call: jest.fn(async () => result) },
  };
}

function list(items) {
  return JSON.stringify({ news: items });
}

test("isRead takes precedence over the false default and IDs are verified", async () => {
  const ctx = context(
    list([{ id: "2", title: "News", isRead: false, isUnread: false }]),
    { data: true },
  );
  expect(await getNews(ctx)).toMatchObject([{ isRead: false, isUnread: true }]);
  await expect(markNewsAsRead(ctx, "2")).rejects.toThrow("still unread");
  const read = context(list([{ id: "2", title: "News", isRead: true }]), {
    data: true,
  });
  await expect(markNewsAsRead(read, "2")).resolves.toBeUndefined();
  await expect(markNewsAsRead(read, "3")).rejects.toThrow(
    "could not be verified",
  );
});

test("failed markAsRead preserves the article and sets isError", async () => {
  const tool = newsModule.tools.find(
    (t) => t.definition.name === "get_news_detail",
  );
  const api = {
    getNewsDetail: async () => ({ title: "Article" }),
    markNewsAsRead: jest.fn().mockRejectedValue(new Error("404")),
  };
  const result = await tool.handler({ api }, { newsId: "7", markAsRead: true });
  expect(result.isError).toBe(true);
  expect(JSON.parse(result.content[0].text)).toMatchObject({
    title: "Article",
    markAsRead: { verified: false, error: "404" },
  });
});

test("253 unread articles can be paged beyond a ten-item preview", async () => {
  const news = Array.from({ length: 253 }, (_, i) => ({
    id: String(i + 1),
    title: "Item",
    isRead: false,
    isUnread: false,
  }));
  const ctx = context(list(news), {
    data: { totalCount: 253, unreadNews: news.slice(0, 10) },
  });
  const result = await getUnreadNewsInfo(ctx, { page: 26, limit: 10 });
  expect(result).toMatchObject({
    totalCount: 253,
    availableCount: 253,
    returnedCount: 3,
    nextPage: null,
    partial: false,
  });
  expect(result.unreadNews.map((t) => t.id)).toEqual(["251", "252", "253"]);
});

test("missing bodies are retried on timeout without dropping the rest of the page", async () => {
  const ctx = context("", {
    totalCount: 3,
    unreadNews: [
      { id: 1, description: "Text" },
      { id: 2, description: "$2a" },
      { id: 3 },
    ],
  });
  ctx.httpClient.get.mockImplementation(async (url) => {
    if (url === "/news/2") throw new Error("timeout");
    return {
      data: JSON.stringify({ newsId: "3", title: "Item", description: "Body" }),
      headers: {},
    };
  });
  const result = await getUnreadNewsInfo(ctx, { includeBody: true });
  expect(ctx.httpClient.get).toHaveBeenCalledTimes(3);
  expect(result.partial).toBe(true);
  expect(result.bodyErrors).toEqual([{ id: "2", error: "timeout" }]);
  expect(result.unreadNews.map((t) => t.description)).toEqual([
    "Text",
    undefined,
    "Body",
  ]);
});

test("negative exam mode with empty personal calendar means unknown", async () => {
  const ctx = context({ result: { data: { gcal: [] } } }, { data: false });
  expect(await checkExamDay(ctx, "2026-12-23")).toMatchObject({
    assessment: "unknown",
    isExamDay: null,
    examDayMode: false,
    personalCalendarMatches: [],
  });
  expect(ctx.httpClient.get.mock.calls[0][0]).toContain(
    "getGoogleCalendarEvents",
  );
  expect(
    JSON.parse(ctx.httpClient.get.mock.calls[0][1].params.input).from,
  ).toBe("2026-12-22T15:00:00.000Z");
});

test("personal exam signals survive unavailable exam mode", async () => {
  const ctx = context(
    {
      result: {
        data: {
          gcal: [
            { summary: "会場試験", startDateTime: "2026-12-23T13:00:00+09:00" },
          ],
        },
      },
    },
    {},
  );
  expect(await checkExamDay(ctx, "2026-12-23")).toMatchObject({
    assessment: "indicated",
    examDayMode: null,
    personalCalendarMatches: [{ title: "会場試験" }],
  });
  await expect(checkExamDay(ctx, "2026-02-30")).rejects.toThrow("valid date");
});

test("requested detail is retained when read updates fail in a batch", async () => {
  const tool = newsModule.tools.find(
    (t) => t.definition.name === "mark_news_as_read",
  );
  const api = {
    markNewsAsRead: jest
      .fn()
      .mockRejectedValueOnce(new Error("not changed"))
      .mockResolvedValueOnce(undefined),
  };
  const result = await tool.handler({ api }, { ids: ["7", "9"] });
  expect(result.isError).toBe(true);
  expect(result.content[0].text).toContain("7: not changed");
  expect(result.content[0].text).toContain("as read: 9");
});

test("unavailable list cannot be mistaken for an empty inbox", async () => {
  const ctx = context("<form>Login</form>", {
    data: { totalCount: 253, topUnreadNewsIds: ["7"] },
  });
  const result = await getUnreadNewsInfo(ctx);
  expect(result).toMatchObject({
    partial: true,
    availableCount: 1,
    totalCount: 253,
  });
  expect(result.warnings.length).toBeGreaterThan(0);
  await expect(getNews(ctx)).rejects.toThrow("unavailable");
  expect(await getNews(context(list([]), {}))).toEqual([]);
});
