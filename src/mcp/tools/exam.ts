import { z } from "zod/v4";
import { defineTool } from "../tool.js";
import { jsonResult } from "../helpers.js";
import type { MCPModule } from "../types.js";

export const examModule: MCPModule = {
  tools: [
    defineTool({
      name: "check_exam_day",
      description:
        "Check if the specified date (or today if omitted) is an exam day",
      input: z.object({
        date: z
          .string()
          .optional()
          .describe("Date in YYYY-MM-DD format (optional, defaults to today)"),
      }),
      run: async (ctx, { date }) => {
        const targetDate = date ? new Date(date) : undefined;
        const result = await ctx.api.isExamDay(targetDate);
        return jsonResult({
          date: targetDate
            ? targetDate.toISOString().split("T")[0]
            : new Date().toISOString().split("T")[0],
          isExamDay: result,
        });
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
