import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { NLobbyApi } from "../api/index.js";
import { BrowserAuth } from "../auth/browser.js";
import { CredentialManager } from "../auth/credentials.js";
import { logger } from "../logger.js";
import { createMcpServer } from "./server.js";

export async function startMcpServer(): Promise<void> {
  const server = createMcpServer({
    api: new NLobbyApi(),
    browserAuth: new BrowserAuth(),
    credentialManager: new CredentialManager(),
  });
  await server.connect(new StdioServerTransport());
  logger.info("N Lobby MCP Server started successfully");
}
