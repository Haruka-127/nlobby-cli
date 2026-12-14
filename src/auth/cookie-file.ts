import { readFile } from "node:fs/promises";
import { CONFIG } from "../config.js";

export const lobbyOrigin = "https://nlobby.nnn.ed.jp";
const sessionName = /^__Secure-next-auth\.session-token(?:\.\d+)?$/;
const supportedName = (name: string) =>
  sessionName.test(name) ||
  name === "__Host-next-auth.csrf-token" ||
  name === "__Secure-next-auth.callback-url";

export async function readCookieFile(path: string): Promise<string> {
  if (new URL(CONFIG.nlobby.baseUrl).origin !== lobbyOrigin)
    throw new Error("Cookie imports require the official N Lobby origin.");
  return parseCookieFile(await readFile(path, "utf8"));
}

// Only the current user's explicitly supplied N Lobby export is supported.
export function parseCookieFile(text: string, now = Date.now()): string {
  const cookies = new Map<string, string>();
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const row = line.replace(/^#HttpOnly_/, "");
    if (!row || row.startsWith("#")) continue;
    const fields = row.split("\t");
    if (fields.length !== 7) continue;
    const [domain, subdomains, path, secure, expires, name, value] = fields;
    const host = domain.replace(/^\./, "").toLowerCase();
    if (
      host !== "nlobby.nnn.ed.jp" &&
      !(host === "nnn.ed.jp" && subdomains === "TRUE")
    )
      continue;
    if (
      !supportedName(name) ||
      path !== "/" ||
      secure !== "TRUE" ||
      !/^[0-9]+$/.test(expires)
    )
      continue;
    if (Number(expires) > 0 && Number(expires) * 1000 <= now) continue;
    if (!value || /[;\s\p{Cc}]/u.test(value)) continue;
    if (cookies.has(name) && cookies.get(name) !== value)
      throw new Error("Ambiguous N Lobby cookie export.");
    cookies.set(name, value);
  }
  if (![...cookies.keys()].some((key) => sessionName.test(key))) {
    throw new Error(
      "No unexpired N Lobby session in this Netscape cookie file. Sign in again.",
    );
  }
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}

// NextAuth may change the number of chunks when it rotates a session.
export function applySessionCookies(
  header: string,
  updates: string[],
  now = Date.now(),
): string {
  const cookies = new Map<string, string>();
  for (const part of header.split(";")) {
    const pair = part.trim();
    const i = pair.indexOf("=");
    if (i > 0) cookies.set(pair.slice(0, i), pair.slice(i + 1));
  }
  let replacing = false;
  for (const update of updates) {
    const [pair, ...attributes] = update
      .split(";")
      .map((value) => value.trim());
    const index = pair.indexOf("=");
    const name = pair.slice(0, index);
    if (index <= 0 || !supportedName(name)) continue;
    const value = pair.slice(index + 1);
    const maxAge = attributes.find((attr) => /^max-age=/i.test(attr));
    const expires = attributes.find((attr) => /^expires=/i.test(attr));
    const expired = maxAge
      ? Number(maxAge.slice(8)) <= 0
      : !!expires && Date.parse(expires.slice(8)) <= now;
    if (!value || expired) {
      cookies.delete(name);
      continue;
    }
    if (sessionName.test(name) && !replacing) {
      for (const key of cookies.keys())
        if (sessionName.test(key)) cookies.delete(key);
      replacing = true;
    }
    cookies.set(name, value);
  }
  if (![...cookies.keys()].some((name) => sessionName.test(name)))
    throw new Error("Session expired. Run nlobby login.");
  return [...cookies].map(([key, value]) => `${key}=${value}`).join("; ");
}
