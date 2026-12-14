import { z } from "zod/v4";
import { defineTool } from "../tool.js";
import { jsonResult } from "../helpers.js";
import type { MCPModule } from "../types.js";

export const accountModule: MCPModule = {
  tools: [
    defineTool({
      name: "get_account_info",
      description:
        "Extract account information by parsing Next.js flight data from a rendered page",
      input: z.object({}),
      run: async (ctx) => {
        return jsonResult(await ctx.api.getAccountInfoFromScript());
      },
    }),
    defineTool({
      name: "get_student_card_screenshot",
      description:
        "Capture a screenshot of the student ID card by following the secure portal redirect flow",
      input: z.object({}),
      errorPrefix: "Error capturing student card screenshot",
      run: async (ctx) => {
        const result = await ctx.api.getStudentCardScreenshot();
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  message:
                    "Student card screenshot captured successfully. Image data attached as base64.",
                  filePath: result.path,
                  studentNo: result.studentNo,
                  secureHost: result.secureHost,
                  callbackUrl: result.callbackUrl,
                  finalUrl: result.finalUrl,
                  elementSize: result.elementSize,
                },
                null,
                2,
              ),
            },
            {
              type: "image",
              mimeType: "image/png",
              data: result.base64,
            },
          ],
        };
      },
    }),
    defineTool({
      name: "update_last_access",
      description: "Update the last access timestamp for the current user",
      input: z.object({}),
      run: async (ctx) => {
        return jsonResult({ success: await ctx.api.updateLastAccess() });
      },
    }),
  ],
};
