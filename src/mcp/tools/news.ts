import {
  markArticlesAsRead,
  newsSortOrders,
  selectNews,
} from "../../domain/news.js";
import { z } from "zod/v4";
import { defineTool } from "../tool.js";
import {
  errorMessage,
  errorResult,
  jsonResult,
  textResult,
} from "../helpers.js";
import type { MCPModule } from "../types.js";

const page = z
  .number()
  .int()
  .positive()
  .default(1)
  .describe("Page number, starting at 1.");

export const newsModule: MCPModule = {
  tools: [
    defineTool({
      name: "get_news",
      description: "Retrieve school news",
      input: z.object({
        page,
        unread: z
          .boolean()
          .default(false)
          .describe("Only include unread articles."),
        category: z
          .string()
          .optional()
          .describe("Filter by category (optional)"),
        limit: z
          .number()
          .min(1)
          .default(10)
          .describe(
            "Maximum number of news items to retrieve (optional, default: 10)",
          ),
        sort: z
          .enum(newsSortOrders)
          .optional()
          .describe(
            "Sort order: 'newest' (default), 'oldest', 'title-asc', 'title-desc'",
          ),
        tab: z
          .enum(["all", "mentor"])
          .default("all")
          .describe(
            "News tab: 'all' (default) or 'mentor' for mentor announcements",
          ),
      }),
      run: async (ctx, { tab, ...filters }) => {
        const news = await ctx.api.getNews({ tab });
        return jsonResult(selectNews(news, filters));
      },
    }),
    defineTool({
      name: "get_news_detail",
      description: "Retrieve detailed information for a specific news article",
      input: z.object({
        newsId: z.string().describe("The ID of the news article to retrieve"),
        markAsRead: z
          .boolean()
          .default(false)
          .describe("Mark the news article as read (optional, default: false)"),
      }),
      run: async (ctx, { newsId, markAsRead }) => {
        const newsDetail = await ctx.api.getNewsDetail(newsId);

        if (!markAsRead) return jsonResult(newsDetail);
        try {
          await ctx.api.markNewsAsRead(newsId);
          return jsonResult({ ...newsDetail, markAsRead: { verified: true } });
        } catch (error) {
          return {
            ...jsonResult({
              ...newsDetail,
              markAsRead: { verified: false, error: errorMessage(error) },
            }),
            isError: true,
          };
        }
      },
    }),
    defineTool({
      name: "mark_news_as_read",
      description: "Mark news articles as read",
      input: z.object({
        ids: z
          .array(z.string())
          .describe("Array of news article IDs to mark as read"),
      }),
      errorPrefix: "Error marking news as read",
      run: async (ctx, { ids }) => {
        if (!ids.length) {
          return errorResult("Error: No news article IDs provided.");
        }

        const { success: results, errors } = await markArticlesAsRead(
          ids,
          (id) => ctx.api.markNewsAsRead(id),
        );

        let responseText = "";
        if (results.length > 0) {
          responseText += `Successfully marked ${results.length} news article(s) as read: ${results.join(", ")}\n`;
        }
        if (errors.length > 0) {
          responseText += `\nFailed to mark ${errors.length} news article(s) as read:\n`;
          for (const { id, error } of errors) {
            responseText += `- ${id}: ${error}\n`;
          }
        }

        return errors.length
          ? errorResult(responseText.trim())
          : textResult(responseText.trim());
      },
    }),
    defineTool({
      name: "get_unread_news_info",
      description:
        "Page through unread articles, optionally filling missing bodies. Check partial, warnings and bodyErrors before reporting completeness.",
      input: z.object({
        page,
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .default(10)
          .describe("Articles per page (1-100)"),
        include_body: z
          .boolean()
          .default(false)
          .describe("Fetch missing article bodies for this page only"),
      }),
      run: async (ctx, { page, limit, include_body }) => {
        const result = await ctx.api.getUnreadNewsInfo({
          page,
          limit,
          includeBody: include_body,
        });
        const response = jsonResult(result);
        return result.partial && !result.availableCount
          ? { ...response, isError: true }
          : response;
      },
    }),
    defineTool({
      name: "download_news_attachment",
      description:
        "Download a news article attachment using the authenticated session",
      input: z.object({
        newsId: z.string().describe("The ID of the news article"),
        index: z
          .number()
          .default(0)
          .describe("Attachment index to download (0-based, default: 0)"),
        outputDir: z
          .string()
          .default(".")
          .describe("Directory to save the file (default: .)"),
      }),
      run: async (ctx, { newsId, index, outputDir }) => {
        const savedPath = await ctx.api.downloadNewsAttachment(
          newsId,
          index,
          outputDir,
        );
        return jsonResult({
          message: "Attachment downloaded successfully",
          path: savedPath,
          newsId,
          index,
        });
      },
    }),
  ],
};
