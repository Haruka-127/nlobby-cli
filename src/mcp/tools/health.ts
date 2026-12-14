import { z } from "zod/v4";
import { defineTool } from "../tool.js";
import {
  errorMessage,
  errorResult,
  jsonResult,
  textResult,
} from "../helpers.js";
import type { MCPModule } from "../types.js";

export const healthModule: MCPModule = {
  tools: [
    defineTool({
      name: "health_check",
      description:
        "Check reachability and server-verified login separately. This does not verify access to each feature.",
      input: z.object({}),
      run: async (ctx) => {
        const status = await ctx.api.healthCheck();
        return status.ok
          ? jsonResult(status)
          : { ...jsonResult(status), isError: true };
      },
    }),
    defineTool({
      name: "debug_connection",
      description: "Debug N Lobby connection with detailed information",
      input: z.object({
        endpoint: z
          .string()
          .default("/news")
          .describe("Endpoint to test (default: /news)"),
      }),
      run: async (ctx, { endpoint }) => {
        return textResult(await ctx.api.debugConnection(endpoint || "/news"));
      },
    }),
    defineTool({
      name: "test_page_content",
      description: "Test page content retrieval and show sample content",
      input: z.object({
        endpoint: z
          .string()
          .default("/news")
          .describe("Endpoint to test (default: /news)"),
        length: z
          .number()
          .default(1000)
          .describe("Number of characters to show (default: 1000)"),
      }),
      run: async (ctx, { endpoint, length }) => {
        const testEndpoint = endpoint || "/news";
        const sampleContent = await ctx.api.testPageContent(
          testEndpoint,
          length || 1000,
        );
        return textResult(
          `Sample content from ${testEndpoint}:\n\n${sampleContent}`,
        );
      },
    }),
    defineTool({
      name: "test_trpc_endpoint",
      description: "Test specific tRPC endpoint with detailed response",
      input: z.object({
        method: z
          .string()
          .default("user.updateLastAccess")
          .describe(
            "tRPC method to test (e.g., news.getUnreadNewsCount, user.updateLastAccess)",
          ),
        params: z
          .string()
          .optional()
          .describe("JSON string of parameters (optional)"),
      }),
      run: async (ctx, { method, params }) => {
        const trpcMethod = method || "user.updateLastAccess";

        try {
          const parsedParams = params ? JSON.parse(params) : {};
          const result = await ctx.api.testTrpcEndpoint(
            trpcMethod,
            parsedParams,
          );
          return textResult(
            `Result of ${trpcMethod} with params ${JSON.stringify(parsedParams)}:\n\n${JSON.stringify(result, null, 2)}`,
          );
        } catch (error) {
          return errorResult(
            `Error testing tRPC endpoint ${trpcMethod}: ${errorMessage(error)}`,
          );
        }
      },
    }),
  ],
};
