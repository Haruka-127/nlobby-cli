import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { CONFIG } from "../config.js";
import { errorMessage } from "./helpers.js";
import { createRegistry } from "./registry.js";
import { resourcesModule } from "./resources/index.js";
import { toolModules } from "./tools/index.js";
import type { MCPContext } from "./types.js";

export function createMcpServer(ctx: MCPContext): Server {
  const registry = createRegistry([...toolModules, resourcesModule]);
  const server = new Server(
    { name: CONFIG.mcp.serverName, version: CONFIG.mcp.serverVersion },
    { capabilities: { resources: {}, tools: {}, prompts: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: registry.tools,
  }));

  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    const tool = registry.getTool(params.name);
    if (!tool) {
      throw new McpError(
        ErrorCode.MethodNotFound,
        `Unknown tool: ${params.name}`,
      );
    }
    return tool.handler(ctx, params.arguments);
  });

  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: registry.resources,
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async ({ params }) => {
    const resource = registry.getResource(params.uri);
    if (!resource) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        `Unknown resource: ${params.uri}`,
      );
    }
    try {
      const text = await resource.handler(ctx);
      return {
        contents: [{ uri: resource.uri, mimeType: resource.mimeType, text }],
      };
    } catch (error) {
      throw new McpError(
        ErrorCode.InternalError,
        `Failed to read resource: ${errorMessage(error)}`,
      );
    }
  });

  server.setRequestHandler(ListPromptsRequestSchema, async () => ({
    prompts: [],
  }));
  server.setRequestHandler(GetPromptRequestSchema, async ({ params }) => {
    throw new McpError(
      ErrorCode.InvalidRequest,
      `Unknown prompt: ${params.name}`,
    );
  });

  return server;
}
