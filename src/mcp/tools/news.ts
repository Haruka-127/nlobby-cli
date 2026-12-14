import {
  markArticlesAsRead,
  newsSortOrders,
  selectNews,
} from "../../domain/news.js";
import { z } from "zod/v4";
import { defineTool } from "../tool.js";
import { logger } from "../../logger.js";
import {
  errorMessage,
  errorResult,
  jsonResult,
  textResult,
} from "../helpers.js";
import type { MCPModule } from "../types.js";

export const newsModule: MCPModule = {
  tools: [
    defineTool({
      name: "get_news",
      description: "Retrieve school news",
      input: z.object({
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
      run: async (ctx, { category, limit, sort, tab }) => {
        try {
          const news = await ctx.api.getNews({ tab });
          return jsonResult(selectNews(news, { category, limit, sort }));
        } catch (error) {
          return errorResult(
            `Error: ${errorMessage(error)}\n\nTo authenticate:\n1. Login to N Lobby in your browser\n2. Open Developer Tools (F12)\n3. Go to Application/Storage tab\n4. Copy cookies and use the set_cookies tool\n5. Use health_check to verify connection`,
          );
        }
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

        if (markAsRead) {
          try {
            await ctx.api.markNewsAsRead(newsId);
          } catch (markError) {
            logger.error(`Failed to mark news ${newsId} as read:`, markError);
          }
        }

        return jsonResult(newsDetail);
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
        "Get unread news information including count and important news flags",
      input: z.object({}),
      run: async (ctx) => {
        return jsonResult(await ctx.api.getUnreadNewsInfo());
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
