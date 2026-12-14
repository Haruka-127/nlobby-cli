import { z } from "zod/v4";
import { defineTool } from "../tool.js";
import { filterCourses, countCoursesBy } from "../../domain/courses.js";
import { jsonResult } from "../helpers.js";
import type { MCPModule } from "../types.js";

export const coursesModule: MCPModule = {
  tools: [
    defineTool({
      name: "get_required_courses",
      description:
        "Retrieve required courses information with detailed progress tracking",
      input: z.object({
        grade: z
          .number()
          .optional()
          .describe("Filter by grade level (1, 2, or 3) (optional)"),
        semester: z
          .string()
          .optional()
          .describe('Filter by term year (e.g., "2024", "2025") (optional)'),
        category: z
          .string()
          .optional()
          .describe(
            'Filter by curriculum category (e.g., "国語", "数学", "英語") (optional)',
          ),
      }),
      run: async (ctx, filters) => {
        const filteredCourses = filterCourses(
          await ctx.api.getRequiredCourses(),
          filters,
        );
        return jsonResult({
          totalCourses: filteredCourses.length,
          filters,
          coursesByGrade: countCoursesBy(filteredCourses, "grade"),
          coursesByCurriculum: countCoursesBy(
            filteredCourses,
            "curriculumName",
          ),
          completedCourses: filteredCourses.filter(
            (course) => course.isCompleted,
          ).length,
          inProgressCourses: filteredCourses.filter(
            (course) => course.isInProgress,
          ).length,
          courses: filteredCourses,
        });
      },
    }),
    defineTool({
      name: "get_learning_resources",
      description: "Get learning resources and study materials",
      input: z.object({
        subject: z.string().optional().describe("Filter by subject (optional)"),
      }),
      run: async (ctx, { subject }) => {
        return jsonResult(await ctx.api.getLearningResources(subject));
      },
    }),
  ],
};
