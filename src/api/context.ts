import type { HttpClient } from "../http-client.js";
import type { NextAuthHandler } from "../auth/nextauth.js";
import type { TRPCClient } from "../trpc-client.js";

import type { SessionManager } from "../auth/session.js";

export interface ApiContext {
  sessions: SessionManager;
  httpClient: HttpClient;
  nextAuth: NextAuthHandler;
  trpcClient: TRPCClient;
  getCookieStatus(): string;
}
