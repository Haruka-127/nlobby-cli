import { z } from "zod/v4";
import { defineTool } from "../tool.js";
import { jsonResult, textResult } from "../helpers.js";
import type { MCPModule } from "../types.js";

export const schoolingModule: MCPModule = {
  tools: [
    defineTool({
      name: "get_schooling",
      description:
        "Fetch schooling schedule from the secure student portal (/mypage/schooling/top)",
      input: z.object({
        html_only: z
          .boolean()
          .default(false)
          .describe(
            "Return raw #main HTML instead of parsed schooling data (optional, default: false)",
          ),
      }),
      errorPrefix: "Error fetching schooling page",
      run: async (ctx, { html_only }) => {
        if (html_only) {
          return textResult(await ctx.api.getSchoolingPageHtml());
        }
        return jsonResult(await ctx.api.getSchooling());
      },
    }),
    defineTool({
      name: "get_schooling_detail",
      description:
        "Fetch schooling application details (申し込み内容) by entry ID from the secure portal",
      input: z.object({
        entry_id: z
          .string()
          .describe("Schooling entry ID (entryId query parameter)"),
        html_only: z
          .boolean()
          .default(false)
          .describe(
            "Return raw #main HTML instead of parsed detail data (optional, default: false)",
          ),
      }),
      errorPrefix: "Error fetching schooling detail",
      run: async (ctx, { entry_id, html_only }) => {
        if (html_only) {
          return textResult(await ctx.api.getSchoolingDetailPageHtml(entry_id));
        }
        return jsonResult(await ctx.api.getSchoolingDetail(entry_id));
      },
    }),
  ],
};
