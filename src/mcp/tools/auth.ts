import { z } from "zod/v4";
import { defineTool } from "../tool.js";
import { jsonResult, textResult } from "../helpers.js";
import { formatAuthStatus, type AuthStatus } from "../../auth/status.js";
import type { MCPModule } from "../types.js";

function getAuthenticationRecommendations(status: AuthStatus): string {
  const recommendations: string[] = [];

  if ((!status.httpLength || !status.trpcLength) && !status.authenticated) {
    recommendations.push(
      "1. Run interactive_login to authenticate with N Lobby",
    );
    recommendations.push(
      "2. Make sure to complete the login process in the browser window",
    );
    recommendations.push(
      '3. Wait for the "Login successful" message before proceeding',
    );
  } else if (!status.synchronized) {
    recommendations.push("1. Cookie synchronization issue detected");
    recommendations.push(
      "2. Try running interactive_login again to refresh all cookies",
    );
  } else if (status.authenticated) {
    recommendations.push("1. Authentication appears to be working correctly");
    recommendations.push(
      "2. If endpoints are still failing, the issue may be server-side",
    );
    recommendations.push("3. Try running health_check to verify connectivity");
  } else {
    recommendations.push(
      "1. Check the authentication status above for specific issues",
    );
    recommendations.push("2. Run health_check to verify overall system health");
  }

  return recommendations.join("\n");
}

const persist = z
  .boolean()
  .default(false)
  .describe(
    "Save the verified login for future CLI and MCP sessions on this computer.",
  );

export const authModule: MCPModule = {
  tools: [
    defineTool({
      name: "set_cookies",
      description: "Set authentication cookies for N Lobby access",
      input: z.object({
        persist,
        cookies: z
          .string()
          .describe("Cookie string from authenticated N Lobby session"),
      }),
      run: async (ctx, { cookies, persist }) => {
        await ctx.api.setCookies(cookies, persist);
        return textResult(
          "Authentication cookies have been set. You can now access real N Lobby data.",
        );
      },
    }),
    defineTool({
      name: "check_cookies",
      description:
        "Inspect local cookie presence only. Use verify_authentication for server status.",
      input: z.object({}),
      run: (ctx) => {
        return textResult(`Cookie status: ${ctx.api.getCookieStatus()}`);
      },
    }),
    defineTool({
      name: "verify_authentication",
      description:
        "Verify authentication status and cookie synchronization across all clients",
      input: z.object({}),
      run: async (ctx) => {
        await ctx.api.refreshSession();
        const status = ctx.api.getAuthStatus();
        return textResult(
          `[INFO] Authentication Verification Report\n\n${formatAuthStatus(status)}\n\n[LOG] Recommendations:\n${getAuthenticationRecommendations(status)}`,
        );
      },
    }),
    defineTool({
      name: "refresh_session",
      description:
        "Verify the current N Lobby session and apply any renewal issued by the server.",
      input: z.object({}),
      run: async (ctx) => jsonResult(await ctx.api.refreshSession()),
    }),
    defineTool({
      name: "interactive_login",
      description:
        "Open browser for manual login to N Lobby (no credentials required)",
      input: z.object({ persist }),
      errorPrefix: "[ERROR] Interactive login failed",
      run: async (ctx, { persist }) => {
        if (process.env.NLOBBY_COOKIE_FILE)
          throw new Error("Login is managed by NLOBBY_COOKIE_FILE.");
        try {
          await ctx.browserAuth.initializeBrowser();
          const extractedCookies = await ctx.browserAuth.interactiveLogin();
          await ctx.api.setCookies(extractedCookies.allCookies, persist);
          return textResult(
            persist
              ? "Login verified and saved."
              : "Login verified for this MCP session.",
          );
        } finally {
          await ctx.browserAuth.close();
        }
      },
    }),
    defineTool({
      name: "login_help",
      description: "Get help and troubleshooting tips for N Lobby login",
      input: z.object({
        email: z
          .string()
          .optional()
          .describe("Your email address (optional, for personalized help)"),
      }),
      run: (ctx, { email }) => {
        let helpMessage = `[LOGIN] N Lobby Login Help\n\n`;

        if (email) {
          const emailValidation = ctx.credentialManager.validateEmail(email);
          helpMessage += `[EMAIL] Email: ${email}\n`;
          helpMessage += `[USER] User Type: ${emailValidation.userType}\n`;
          helpMessage += `[SUCCESS] Valid: ${emailValidation.valid ? "Yes" : "No"}\n\n`;

          if (!emailValidation.valid) {
            helpMessage += `[ERROR] Issue: ${emailValidation.message}\n\n`;
          }

          helpMessage += ctx.credentialManager.getLoginGuidance(
            emailValidation.userType,
          );
        } else {
          helpMessage += ctx.credentialManager.getLoginGuidance("unknown");
        }

        helpMessage += `\n\n${ctx.credentialManager.getTroubleshootingTips()}`;

        const stats = ctx.credentialManager.getSessionStats();
        helpMessage += `\n\n[STATUS] Session Stats:\n- Active sessions: ${stats.total - stats.expired}\n- Expired sessions: ${stats.expired}`;

        return textResult(helpMessage);
      },
    }),
  ],
};
