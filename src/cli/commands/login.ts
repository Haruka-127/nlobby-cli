import { Command } from "commander";
import { readCookieFile } from "../../auth/cookie-file.js";
import { NLobbyApi } from "../../api/index.js";
import { BrowserAuth } from "../../auth/browser.js";
import { CredentialManager } from "../../auth/credentials.js";

export function buildLoginCommand(api: NLobbyApi): Command {
  const login = new Command("login")
    .description("Authenticate with N Lobby via browser")
    .action(async () => {
      console.log("Opening browser for N Lobby authentication...");
      const browserAuth = new BrowserAuth();
      try {
        await browserAuth.initializeBrowser();
        const result = await browserAuth.interactiveLogin();
        await api.setCookies(result.allCookies, true);
        console.log("[OK] Login verified and saved.");
      } finally {
        await browserAuth.close();
      }
    });

  return login;
}

export function buildLoginHelpCommand(): Command {
  const credMgr = new CredentialManager();

  const help = new Command("login-help")
    .description("Get help and troubleshooting tips for N Lobby login")
    .option("--email <email>", "Your email address (for personalized guidance)")
    .action((opts: { email?: string }) => {
      let msg = "[LOGIN] N Lobby Login Help\n";
      if (opts.email) {
        const validation = credMgr.validateEmail(opts.email);
        msg += `\nEmail: ${opts.email}`;
        msg += `\nUser type: ${validation.userType}`;
        msg += `\nValid: ${validation.valid ? "Yes" : "No"}`;
        if (!validation.valid && validation.message) {
          msg += `\nIssue: ${validation.message}`;
        }
        msg += "\n";
        msg += credMgr.getLoginGuidance(validation.userType);
      } else {
        msg += credMgr.getLoginGuidance("unknown");
      }
      msg += "\n";
      msg += credMgr.getTroubleshootingTips();
      const stats = credMgr.getSessionStats();
      msg += `\n\n[STATUS] Session stats: ${stats.total - stats.expired} active, ${stats.expired} expired`;
      console.log(msg);
    });

  return help;
}

export function buildCookiesCommand(api: NLobbyApi): Command {
  const cookies = new Command("cookies").description(
    "Manage authentication cookies",
  );

  cookies
    .command("set <cookies>")
    .description("Set cookies manually")
    .action(async (cookiesStr: string) => {
      await api.setCookies(cookiesStr, true);
      console.log("[OK] Cookies saved.");
    });

  cookies
    .command("import <file>")
    .description(
      "Verify and save your N Lobby session from a Netscape cookie file",
    )
    .action(async (file: string) => {
      await api.setCookies(await readCookieFile(file), true);
      console.log("[OK] N Lobby session verified and saved.");
    });

  cookies
    .command("refresh")
    .description("Verify your session and save any renewal issued by N Lobby")
    .action(async () => {
      const result = await api.refreshSession();
      console.log(
        "[OK] Session verified.",
        result.expires ? "Expires " + result.expires : "",
      );
    });

  cookies
    .command("check")
    .description("Show current cookie/authentication status")
    .action(() => {
      console.log(api.getCookieStatus());
    });

  return cookies;
}
