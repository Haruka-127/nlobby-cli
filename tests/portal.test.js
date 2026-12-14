import { jest } from "@jest/globals";
import { HttpClientError } from "../src/http-client.js";

const launch = jest.fn();
jest.unstable_mockModule("../src/auth/puppeteer-launch.js", () => ({
  launchPuppeteerBrowser: launch,
}));
const { getDesignatedSchool } = await import("../src/api/designated-school.js");
const { markNewsAsRead } = await import("../src/api/news.js");
let page, close;

beforeEach(() => {
  page = {
    setViewport: jest.fn(),
    setUserAgent: jest.fn(),
    setCookie: jest.fn(),
    goto: jest.fn(async () => ({ ok: () => true, status: () => 200 })),
    url: jest.fn(),
    waitForSelector: jest.fn(),
    $eval: jest.fn(),
  };
  close = jest.fn();
  launch.mockReset().mockResolvedValue({ newPage: async () => page, close });
});

function context() {
  return {
    getCookieStatus: () => "",
    sessions: { profile: async () => ({ user: { studentNo: "00N000" } }) },
    httpClient: {
      defaults: { headers: { Cookie: "demo=fixture" } },
      get: jest.fn(),
    },
    trpcClient: { call: jest.fn() },
  };
}

test("a 404 opens only the requested article and requires read-back", async () => {
  const ctx = context();
  const missing = new HttpClientError("Not found");
  missing.response = { status: 404 };
  ctx.trpcClient.call.mockRejectedValue(missing);
  page.url.mockReturnValue("https://nlobby.nnn.ed.jp/news/42");
  ctx.httpClient.get.mockResolvedValue({
    headers: {},
    data: JSON.stringify({
      news: [{ id: "42", title: "Demo", isRead: false }],
    }),
  });
  await expect(markNewsAsRead(ctx, "42")).rejects.toThrow("still unread");
  expect(page.goto).toHaveBeenCalledWith(
    "https://nlobby.nnn.ed.jp/news/42",
    expect.anything(),
  );
  expect(ctx.trpcClient.call).toHaveBeenCalledTimes(1);
  expect(close).toHaveBeenCalledTimes(1);
});

test("designated school search keeps one page for the form and result", async () => {
  const url = "https://secure.nnn.ed.jp/mypage/designated_school/index";
  page.url.mockReturnValue(url);
  page.$eval
    .mockResolvedValueOnce(
      '<form id="_searched"><input name="_" value="test"></form>',
    )
    .mockResolvedValueOnce('<span class="count-number">0</span>');
  const result = await getDesignatedSchool(context(), { prefectures: [13] });
  expect(launch).toHaveBeenCalledTimes(1);
  expect(page.goto.mock.calls[1][0]).toBe(url + "?p=13&_=test");
  expect(result.entries).toEqual([]);
  expect(close).toHaveBeenCalledTimes(1);
});
