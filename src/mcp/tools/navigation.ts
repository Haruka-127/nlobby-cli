import { z } from "zod/v4";
import { defineTool } from "../tool.js";
import { jsonResult } from "../helpers.js";
import type { MCPModule } from "../types.js";

export const navigationModule: MCPModule = {
  tools: [
    defineTool({
      name: "get_navigation_menus",
      description: "Get main navigation menu list",
      input: z.object({}),
      run: async (ctx) => {
        return jsonResult(await ctx.api.getMainNavigations());
      },
    }),
    defineTool({
      name: "get_notifications",
      description: "Get notification messages",
      input: z.object({}),
      run: async (ctx) => {
        return jsonResult(await ctx.api.getNotificationMessages());
      },
    }),
    defineTool({
      name: "get_user_interests",
      description: "Get user interest tags (optionally with icon information)",
      input: z.object({
        with_icon: z
          .boolean()
          .default(false)
          .describe(
            "Whether to include icon information (optional, default: false)",
          ),
      }),
      run: async (ctx, { with_icon }) => {
        return jsonResult(await ctx.api.getUserInterests(with_icon));
      },
    }),
    defineTool({
      name: "get_interest_weights",
      description: "Get interest weight scale definitions",
      input: z.object({}),
      run: async (ctx) => {
        return jsonResult(await ctx.api.getInterestWeights());
      },
    }),
  ],
};
