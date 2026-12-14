import { z } from "zod/v4";
import { defineTool } from "../tool.js";
import { jsonResult, textResult } from "../helpers.js";
import type { MCPModule } from "../types.js";

export const designatedSchoolModule: MCPModule = {
  tools: [
    defineTool({
      name: "get_designated_school",
      description:
        "Fetch designated school (指定校) recommendations from the secure student portal (/mypage/designated_school/index)",
      input: z.object({
        html_only: z
          .boolean()
          .default(false)
          .describe(
            "Return raw #main HTML instead of parsed data (optional, default: false)",
          ),
        page: z
          .number()
          .optional()
          .describe("Page number for search results (optional)"),
        prefectures: z
          .array(z.number())
          .optional()
          .describe("Prefecture filter codes (optional, e.g. [13] for Tokyo)"),
        school_types: z
          .array(z.number())
          .optional()
          .describe(
            "School type codes: 1=university, 2=junior college, 3=vocational (optional)",
          ),
        school_name: z
          .string()
          .optional()
          .describe("School name filter (optional)"),
        school_name_exact: z
          .boolean()
          .optional()
          .describe("Match school name exactly (optional)"),
        faculty_name: z
          .string()
          .optional()
          .describe("Faculty name filter (optional)"),
        faculty_name_exact: z
          .boolean()
          .optional()
          .describe("Match faculty name exactly (optional)"),
        freeword: z.string().optional().describe("Free word search (optional)"),
        freeword_exact: z
          .boolean()
          .optional()
          .describe("Match free word exactly (optional)"),
        selection_deadline_before: z
          .string()
          .optional()
          .describe(
            "Selection deadline on or before YYYY/MM/DD or YYYY-MM-DD (optional)",
          ),
      }),
      errorPrefix: "Error fetching designated school page",
      run: async (
        ctx,
        {
          html_only,
          page,
          prefectures,
          school_types,
          school_name,
          school_name_exact,
          faculty_name,
          faculty_name_exact,
          freeword,
          freeword_exact,
          selection_deadline_before,
        },
      ) => {
        const searchOptions = {
          page,
          prefectures,
          schoolTypes: school_types,
          schoolName: school_name,
          schoolNameExact: school_name_exact,
          facultyName: faculty_name,
          facultyNameExact: faculty_name_exact,
          freeword,
          freewordExact: freeword_exact,
          selectionDeadlineBefore: selection_deadline_before,
        };

        if (html_only) {
          return textResult(
            await ctx.api.getDesignatedSchoolPageHtml(searchOptions),
          );
        }
        return jsonResult(await ctx.api.getDesignatedSchool(searchOptions));
      },
    }),
  ],
};
