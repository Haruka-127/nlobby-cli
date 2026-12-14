import { load } from "cheerio";
import { CONFIG } from "../config.js";

const signInPath = /^\/(?:(?:api\/)?auth\/)?(?:log-?in|sign-?in)(?:\/|$)/i;
const signInMessage = /^(?:再度|もう一度)?ログインしてください[。.]?$/;
const expiredMessage =
  /^セッション(?:が切れました|の有効期限が切れました)[。.]?\s*/;
const deniedMessage =
  /^(?:(?:401|403)\s*[:-]?\s*)?(?:unauthorized|access denied|アクセス権限がありません)[。.]?$/i;

export function pageAccessIssue(html: string, finalPath?: string) {
  if (finalPath && signInPath.test(finalPath)) return "sign-in redirect";

  // Next.js embeds announcements and translations in scripts. Only inspect
  // page-level signals, never the mere presence of a phrase in the payload.
  const $ = load(html);
  $("script, style, template, noscript, [hidden], [aria-hidden=true]").remove();
  const main = $("main, #main, [role=main]").first();
  const root = main.length ? main : $("body");
  const text = root.text().replace(/\s+/g, " ").trim();
  const heading = root.find("h1").first().text().trim();
  const title = $("title").text().trim();
  if ([text, heading, title].some((label) => deniedMessage.test(label))) {
    return "access denied";
  }

  for (const form of root.find("form")) {
    if ($(form).find('input[type="password"]').length) return "sign-in form";
    const action = $(form).attr("action");
    if (action) {
      try {
        if (signInPath.test(new URL(action, CONFIG.nlobby.baseUrl).pathname))
          return "sign-in form";
      } catch {
        // An invalid form target does not establish login state.
      }
    }
  }
  // An article title or body can itself be an instruction to sign in.
  if (root.find('article, a[href^="/news/"], [role="grid"]').length)
    return undefined;
  const prompt = text.replace(expiredMessage, "");
  if (
    (text !== "" && prompt === "") ||
    signInMessage.test(prompt) ||
    /^(?:login|sign in|ログイン)(?:\s*[-|｜]\s*N Lobby)?$/i.test(title)
  ) {
    return "sign-in page";
  }
  return undefined;
}
