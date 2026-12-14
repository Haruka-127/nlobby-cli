import type { ApiContext } from "../api/context.js";

export function getAuthStatus(ctx: ApiContext) {
  const httpLength = ctx.httpClient.defaults.headers.Cookie?.length ?? 0;
  const trpcLength = ctx.trpcClient.cookieLength;
  const cookies = ctx.nextAuth.getCookies();

  return {
    httpLength,
    trpcLength,
    nextAuthLength: ctx.nextAuth.getCookieHeader()?.length ?? 0,
    authenticated: ctx.nextAuth.isAuthenticated(),
    hasSessionToken: Boolean(cookies.sessionToken),
    hasCsrfToken: Boolean(cookies.csrfToken),
    hasCallbackUrl: Boolean(cookies.callbackUrl),
    synchronized: httpLength === trpcLength && trpcLength > 0,
  };
}

export type AuthStatus = ReturnType<typeof getAuthStatus>;

export function formatAuthStatus(status: AuthStatus): string {
  return `[INFO] Authentication Status:
[HTTP] HTTP client: ${status.httpLength ? "[SUCCESS] cookies set" : "[ERROR] no cookies"} (${status.httpLength} chars)
[DEBUG] tRPC client: ${status.trpcLength ? "[SUCCESS] cookies set" : "[ERROR] no cookies"} (${status.trpcLength} chars)
[AUTH] NextAuth: ${status.authenticated ? "[LOCAL] session token present" : "[LOCAL] session token missing"} (${status.nextAuthLength} chars)
   - Session token: ${status.hasSessionToken ? "[SUCCESS] present" : "[ERROR] missing"}
   - CSRF token: ${status.hasCsrfToken ? "[SUCCESS] present" : "[ERROR] missing"}
   - Callback URL: ${status.hasCallbackUrl ? "[SUCCESS] present" : "[ERROR] missing"}

Cookie Synchronization: ${status.synchronized ? "[SUCCESS] synchronized" : "[ERROR] not synchronized"}
${!status.synchronized && status.httpLength ? "[WARNING] Cookie length mismatch detected - may cause authentication issues" : ""}`;
}
