import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { NLobbyApi } from "../api/index.js";
import { BrowserAuth } from "../auth/browser.js";
import { CredentialManager } from "../auth/credentials.js";
import { logger } from "../logger.js";
import { createMcpServer } from "./server.js";

export async function startMcpServer(http = false): Promise<void> {
  const ctx = {
    api: new NLobbyApi(),
    browserAuth: new BrowserAuth(),
    credentialManager: new CredentialManager(),
  };
  if (http) {
    const { createHttpServer } = await import("./http.js");
    const host = process.env.NLOBBY_BIND || "127.0.0.1";
    const port = Number(process.env.NLOBBY_PORT || 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      throw new Error("Invalid NLOBBY_PORT.");
    const server = createHttpServer(
      ctx,
      process.env.NLOBBY_MCP_TOKEN,
      process.env.NLOBBY_ALLOWED_ORIGIN,
    );
    server.listen(port, host, () =>
      process.stderr.write(`N Lobby MCP listening on ${host}:${port}/mcp\n`),
    );
    return;
  }
  const server = createMcpServer(ctx);
  await server.connect(new StdioServerTransport());
  logger.info("N Lobby MCP Server started successfully");
}
