import { z } from "zod/v4";
import { defineTool } from "../tool.js";
import {
  getCalendarType,
  resolveCalendarRange,
} from "../../domain/calendar.js";
import { jsonResult, textResult } from "../helpers.js";
import type { MCPModule } from "../types.js";

const dateFields = {
  from_date: z
    .string()
    .optional()
    .describe(
      "Start date in YYYY-MM-DD format (optional). If only from_date is provided, it will be treated as a single day.",
    ),
  to_date: z
    .string()
    .optional()
    .describe(
      "End date in YYYY-MM-DD format (optional). Must be at least 1 day after from_date when both are provided.",
    ),
};

export const scheduleModule: MCPModule = {
  tools: [
    defineTool({
      name: "get_schedule",
      description:
        "Get school schedule for a specific date (backward compatibility)",
      input: z.object({
        date: z
          .string()
          .optional()
          .describe("Date in YYYY-MM-DD format (optional, defaults to today)"),
      }),
      run: async (ctx, { date }) => {
        return jsonResult(await ctx.api.getScheduleByDate(date));
      },
    }),
    defineTool({
      name: "get_calendar_events",
      description: "Get calendar events with advanced options",
      input: z.object({
        calendar_type: z
          .enum(["personal", "school"])
          .default("personal")
          .describe("Type of calendar to retrieve (personal or school)"),
        ...dateFields,
        period: z
          .enum(["today", "week", "month"])
          .optional()
          .describe(
            'Predefined period (optional, overrides from/to dates). Use "today" for single day queries.',
          ),
      }),
      run: async (ctx, { calendar_type, from_date, to_date, period }) => {
        const calendarType = getCalendarType(calendar_type);
        const dateRange = resolveCalendarRange({
          period,
          from: from_date,
          to: to_date,
        });
        const schedule = await ctx.api.getSchedule(calendarType, dateRange);
        const rangeLabel = dateRange
          ? ` from ${dateRange.from.toDateString()} to ${dateRange.to.toDateString()}`
          : " (current week)";

        return textResult(
          `[DATE] Calendar Events (${calendar_type})${rangeLabel}\n\n${JSON.stringify(schedule, null, 2)}`,
        );
      },
    }),
    defineTool({
      name: "test_calendar_endpoints",
      description: "Test both personal and school calendar endpoints",
      input: z.object({
        ...dateFields,
      }),
      errorPrefix: "Error testing calendar endpoints",
      run: async (ctx, { from_date, to_date }) => {
        const dateRange = resolveCalendarRange({
          from: from_date,
          to: to_date,
        });
        const testResults = await ctx.api.testCalendarEndpoints(dateRange);
        const reportLines = [
          "[TEST] Calendar Endpoints Test Results",
          "=".repeat(40),
          "",
          `[DATE] Test Period: ${
            dateRange
              ? `${dateRange.from.toDateString()} to ${dateRange.to.toDateString()}`
              : "Current week (default)"
          }`,
          "",
          "[PERSONAL] Personal Calendar:",
          `   Status: ${testResults.personal.success ? "[SUCCESS] Success" : "[ERROR] Failed"}`,
          `   Events: ${testResults.personal.count}`,
          testResults.personal.error
            ? `   Error: ${testResults.personal.error}`
            : "",
          "",
          "[SCHOOL] School Calendar:",
          `   Status: ${testResults.school.success ? "[SUCCESS] Success" : "[ERROR] Failed"}`,
          `   Events: ${testResults.school.count}`,
          testResults.school.error
            ? `   Error: ${testResults.school.error}`
            : "",
          "",
          "[STATUS] Summary:",
          "   Total Endpoints: 2",
          `   Successful: ${
            (testResults.personal.success ? 1 : 0) +
            (testResults.school.success ? 1 : 0)
          }`,
          `   Failed: ${
            (testResults.personal.success ? 0 : 1) +
            (testResults.school.success ? 0 : 1)
          }`,
          `   Total Events: ${testResults.personal.count + testResults.school.count}`,
        ];

        return textResult(reportLines.filter(Boolean).join("\n"));
      },
    }),
    defineTool({
      name: "get_calendar_filters",
      description: "Get lobby calendar filter list",
      input: z.object({}),
      run: async (ctx) => {
        return jsonResult(await ctx.api.getLobbyCalendarFilters());
      },
    }),
  ],
};
