import { z } from "zod/v4";
import { defineTool } from "../tool.js";
import { jsonResult } from "../helpers.js";
import type { MCPModule } from "../types.js";

export const examModule: MCPModule = {
  tools: [
    defineTool({
      name: "check_exam_day",
      description:
        "Check exam mode and personal calendar signals in Japan. Missing signals do not rule out a venue exam.",
      input: z.object({
        date: z
          .string()
          .optional()
          .describe(
            "Date in YYYY-MM-DD format (optional, defaults to today in Japan)",
          ),
      }),
      run: async (ctx, { date }) => {
        return jsonResult(await ctx.api.checkExamDay(date));
      },
    }),
    defineTool({
      name: "finish_exam_day_mode",
      description: "Finish exam day mode",
      input: z.object({}),
      run: async (ctx) => {
        return jsonResult({ success: await ctx.api.finishExamDayMode() });
      },
    }),
    defineTool({
      name: "get_exam_otp",
      description: "Get one-time password for exam",
      input: z.object({}),
      run: async (ctx) => {
        return jsonResult(await ctx.api.getExamOneTimePassword());
      },
    }),
  ],
};
