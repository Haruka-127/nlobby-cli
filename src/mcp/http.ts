import { createHash, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpServer } from "./server.js";
import type { MCPContext } from "./types.js";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function createHttpServer(
  ctx: MCPContext,
  token: string | undefined,
  allowedOrigin?: string,
) {
  if (!token?.trim() || /\s/.test(token))
    throw new Error(
      "Set NLOBBY_MCP_TOKEN to a private bearer token for HTTP mode.",
    );
  const expected = digest(`Bearer ${token}`);
  const origin = allowedOrigin ? new URL(allowedOrigin).origin : undefined;
  return createServer(async (req, res) => {
    if (req.url !== "/mcp") {
      res.writeHead(404).end();
      return;
    }
    if (req.headers.origin !== undefined && req.headers.origin !== origin) {
      res.writeHead(403).end();
      return;
    }
    if (origin && req.headers.origin === origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Authorization, Content-Type, MCP-Protocol-Version, MCP-Session-Id",
      );
      res.setHeader("Vary", "Origin");
      if (req.method === "OPTIONS") {
        res.writeHead(204).end();
        return;
      }
    }
    if (!timingSafeEqual(expected, digest(req.headers.authorization ?? ""))) {
      res.writeHead(401, { "WWW-Authenticate": "Bearer" }).end();
      return;
    }
    if (req.method !== "POST") {
      res.writeHead(405, { Allow: "POST" }).end();
      return;
    }

    // Each HTTP request owns its transport. The verified N Lobby login is shared.
    const server = createMcpServer(ctx);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.once("close", () => {
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
}
