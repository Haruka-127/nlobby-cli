import { jest } from "@jest/globals";
import {
  parseCookieFile,
  applySessionCookies,
} from "../src/auth/cookie-file.js";

const fetch = jest.fn();
jest.unstable_mockModule("node-fetch", () => ({ default: fetch }));
const { SessionManager } = await import("../src/auth/session.js");
const { healthCheck } = await import("../src/api/health.js");
const { TRPCClient } = await import("../src/trpc-client.js");
const { NextAuthHandler } = await import("../src/auth/nextauth.js");
const key = "__Secure-next-auth.session-token";
const original = key + "=demo";
const rotated = key + "=renewed";
const valid = { user: { name: "Demo" }, expires: "2099-01-01T00:00:00Z" };

function response(data, updates = []) {
  const headers = new Headers({ "content-type": "application/json" });
  headers.raw = () => ({ "set-cookie": updates });
  return {
    ok: true,
    status: 200,
    headers,
    json: async () => data,
    text: async () => JSON.stringify(data),
  };
}
function mockSession(header = original) {
  const store = {
    read: () => header,
    write: jest.fn((value) => {
      header = value;
    }),
  };
  const apply = jest.fn();
  const sessions = new SessionManager(store, apply);
  return { store, apply, sessions };
}
beforeEach(() => fetch.mockReset());

test("Netscape imports filter unrelated hosts, paths, expired and non-login rows", () => {
  const file = [
    "# Netscape HTTP Cookie File",
    "other.example\tFALSE\t/\tTRUE\t0\t" + key + "\tother",
    "nlobby.nnn.ed.jp\tFALSE\t/private\tTRUE\t0\t" + key + "\tignored",
    "nlobby.nnn.ed.jp\tFALSE\t/\tTRUE\t10\t" + key + "\texpired",
    "nlobby.nnn.ed.jp\tFALSE\t/\tTRUE\t0\tanalytics\tignored",
    "#HttpOnly_nlobby.nnn.ed.jp\tFALSE\t/\tTRUE\t0\t" + key + "\tdemo",
  ];
  expect(parseCookieFile(file.join("\r\n"))).toBe(original);
  expect(() => parseCookieFile(file.slice(0, -1).join("\n"))).toThrow(
    "No unexpired",
  );
});

test("rotation handles chunk count changes, deletion and unrelated updates", () => {
  const before = key + ".0=one; " + key + ".1=two";
  expect(applySessionCookies(before, [rotated + "; Path=/", "other=no"])).toBe(
    rotated,
  );
  expect(() => applySessionCookies(original, [key + "=; Max-Age=0"])).toThrow(
    "expired",
  );
  expect(
    new NextAuthHandler().parseCookies(key + ".1=two; " + key + ".0=one")
      .sessionToken,
  ).toBe("onetwo");
});

test("concurrent requests share verification, apply rotation and reuse the cache", async () => {
  const { sessions, store, apply } = mockSession();
  fetch.mockResolvedValue(
    response(valid, [rotated + "; Path=/; Secure; HttpOnly"]),
  );
  await Promise.all([sessions.beforeRequest(), sessions.beforeRequest()]);
  expect(await sessions.profile()).toMatchObject(valid);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(apply).toHaveBeenLastCalledWith(rotated);
  expect(store.write).toHaveBeenCalledWith(rotated);
  const report = await sessions.refresh();
  expect(fetch.mock.calls[1][1].headers.Cookie).toBe(rotated);
  expect(JSON.stringify(report)).not.toContain(rotated);
});

test("unverified imports do not replace a saved login, memory sign-ins stay local", async () => {
  const { sessions, store } = mockSession();
  fetch
    .mockResolvedValueOnce(response({}))
    .mockResolvedValueOnce(response(valid))
    .mockResolvedValueOnce(response(valid, [rotated]));
  await expect(sessions.signIn("bad", true)).rejects.toThrow("expired");
  await sessions.signIn(key + "=memory", false);
  await sessions.refresh();
  expect(store.write).not.toHaveBeenCalled();
  expect(store.read()).toBe(original);
});

test("health separates public reachability, expired login and unavailable service", async () => {
  const { sessions } = mockSession();
  fetch
    .mockResolvedValueOnce(response({}))
    .mockRejectedValueOnce(new Error("down"))
    .mockResolvedValueOnce(response(valid));
  expect(await healthCheck({ sessions })).toMatchObject({
    ok: false,
    reachable: true,
    authenticated: false,
  });
  expect(await healthCheck({ sessions })).toMatchObject({
    ok: false,
    reachable: false,
    authenticated: null,
  });
  expect(await healthCheck({ sessions })).toMatchObject({
    ok: true,
    reachable: true,
    authenticated: true,
  });
});

test("mutation sends one JSON string, not a bare numeric ID", async () => {
  const client = new TRPCClient(new NextAuthHandler());
  client.setAllCookies(original);
  fetch.mockResolvedValue(response({ result: { data: true } }));
  await client.call("news.upsertBrowsingHistory", "123", { postOnly: true });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1]).toMatchObject({
    method: "POST",
    body: JSON.stringify("123"),
  });
});

test("a stale GET can refresh once while POST is never replayed", async () => {
  const refresh = jest.fn(async () => {});
  const client = new TRPCClient(new NextAuthHandler(), undefined, refresh);
  client.setAllCookies(original);
  const denied = { ...response({}), ok: false, status: 401 };
  fetch
    .mockResolvedValueOnce(denied)
    .mockResolvedValueOnce(response({ result: { data: 5 } }))
    .mockResolvedValueOnce(denied);
  expect(await client.call("news.getUnreadNewsCount")).toEqual({ data: 5 });
  await expect(
    client.call("news.upsertBrowsingHistory", "2", { postOnly: true }),
  ).rejects.toThrow("expired");
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls.map(([, opts]) => opts.method)).toEqual([
    "GET",
    "GET",
    "POST",
  ]);
});

test("mounted export stays read-only and renewed credentials survive restarts without crossing files", async () => {
  const { default: os } = await import("node:os");
  const { mkdtempSync, writeFileSync, readFileSync, rmSync } = await import(
    "node:fs"
  );
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(os.tmpdir(), "nlobby-file-test-"));
  const file = join(dir, "export.txt");
  const fixture = (value) =>
    "nlobby.nnn.ed.jp\tFALSE\t/\tTRUE\t0\t" + key + "\t" + value + "\n";
  const home = jest.spyOn(os, "homedir").mockReturnValue(dir);
  const old = process.env.NLOBBY_COOKIE_FILE;
  try {
    process.env.NLOBBY_COOKIE_FILE = file;
    writeFileSync(file, fixture("demo"));
    const { NLobbyApi } = await import("../src/api/index.js");
    fetch.mockResolvedValueOnce(response(valid, [rotated]));
    const app = new NLobbyApi();
    expect(app.httpClient.defaults.headers.Cookie).toBe(original);
    await app.refreshSession();
    expect(readFileSync(file, "utf8")).toBe(fixture("demo"));
    expect(new NLobbyApi().httpClient.defaults.headers.Cookie).toBe(rotated);
    writeFileSync(file, fixture("other"));
    expect(new NLobbyApi().httpClient.defaults.headers.Cookie).toBe(
      key + "=other",
    );
  } finally {
    home.mockRestore();
    if (old === undefined) delete process.env.NLOBBY_COOKIE_FILE;
    else process.env.NLOBBY_COOKIE_FILE = old;
    rmSync(dir, { recursive: true, force: true });
  }
});
