import { jest } from "@jest/globals";
import { getNews, getNewsDetail } from "../src/api/news.js";
import { fetchRenderedHtml } from "../src/api/shared.js";
import { debugConnection, testPageContent } from "../src/api/health.js";

function response(data, finalPath = "/news") {
  return {
    status: 200,
    headers: { "content-type": "text/html" },
    data,
    finalPath,
  };
}

function context(...pages) {
  const get = jest.fn().mockResolvedValue(pages.at(-1));
  for (const page of pages) get.mockResolvedValueOnce(page);
  return {
    httpClient: { defaults: { headers: {} }, get },
    sessions: { refresh: jest.fn(async () => ({ authenticated: true })) },
    getCookieStatus: () => "",
    nextAuth: { isAuthenticated: () => true },
  };
}

const announcement = '<a href="/news/42">進路のお知らせ</a>';

test("an announcement may include sign-in instructions in Next.js data", async () => {
  const news = [
    {
      id: "42",
      title: "手続き",
      description: "申請サイトにログインしてください。",
    },
  ];
  const payload = JSON.stringify([
    1,
    "1:" + JSON.stringify([["$", "component", null, { news }]]),
  ]);
  const ctx = context(
    response("<script>self.__next_f.push(" + payload + ")</script>"),
  );
  expect(await getNews(ctx)).toMatchObject([{ id: "42", title: "手続き" }]);
  expect(ctx.sessions.refresh).not.toHaveBeenCalled();
});

test("article bodies can quote login or access errors", async () => {
  const description =
    "セッションが切れたらログインしてください。Access denied と表示される場合";
  const html = JSON.stringify({
    newsId: "42",
    header: { title: "手順" },
    description,
  });
  expect(await getNewsDetail(context(response(html)), "42")).toMatchObject({
    content: description,
  });
});

test("hidden login templates and localized errors do not block news or diagnostics", async () => {
  const html =
    '<script>const message="Unauthorized";</script><template><form action="/login"></form></template><div hidden>セッションが切れました</div>' +
    announcement;
  const ctx = context(response(html));
  expect(await getNews(ctx)).toMatchObject([{ id: "42" }]);
  expect(await debugConnection(ctx)).not.toMatch(/\[BLOCKED\]|login keywords/);
  expect(await testPageContent(ctx)).not.toContain("[WARNING]");
});

test.each([
  response(
    '<form action="/api/auth/signin/google"><button>Continue</button></form>',
  ),
  response("<form><input type=password></form>"),
  response("<main>ログインしてください。</main>"),
  response("<main>セッションが切れました。再度ログインしてください。</main>"),
  response("<main>Continue</main>", "/login"),
])(
  "a persistent sign-in page is reported after one session check (%#)",
  async (login) => {
    const ctx = context(login);
    await expect(fetchRenderedHtml(ctx, "/news")).rejects.toThrow(/sign-in/i);
    expect(ctx.sessions.refresh).toHaveBeenCalledTimes(1);
    expect(ctx.httpClient.get).toHaveBeenCalledTimes(2);
  },
);

test("a redirected HTML read can recover after refreshing the server session", async () => {
  const ctx = context(
    response("Continue", "/api/auth/signin"),
    response(announcement),
  );
  expect(await getNews(ctx)).toMatchObject([{ id: "42" }]);
  expect(ctx.sessions.refresh).toHaveBeenCalledTimes(1);
});

test("a failed refresh surfaces the session failure and stops the read", async () => {
  const ctx = context(response("<form action='/login'></form>"));
  ctx.sessions.refresh.mockRejectedValueOnce(new Error("Session expired"));
  await expect(getNews(ctx)).rejects.toThrow("Session expired");
  expect(ctx.httpClient.get).toHaveBeenCalledTimes(1);
});

test("a login instruction used as a link title is still an announcement", async () => {
  const ctx = context(
    response('<main><a href="/news/42">ログインしてください</a></main>'),
  );
  expect(await getNews(ctx)).toMatchObject([{ id: "42" }]);
  expect(ctx.sessions.refresh).not.toHaveBeenCalled();
});

test("an access denial is different from a login prompt", async () => {
  const ctx = context(response("<main><h1>Access denied</h1></main>"));
  await expect(getNews(ctx)).rejects.toThrow("Access denied");
  expect(ctx.sessions.refresh).not.toHaveBeenCalled();
});
