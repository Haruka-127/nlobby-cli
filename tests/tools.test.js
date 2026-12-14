import { jest } from "@jest/globals";
import { toolModules } from "../src/mcp/tools/index.js";
import { resourcesModule } from "../src/mcp/resources/index.js";

const tools = toolModules.flatMap((module) => module.tools);
const call = (name, api, args) =>
  tools.find((tool) => tool.definition.name === name).handler({ api }, args);

test("tool and resource identifiers are unique and stable", () => {
  const names = tools.map(({ definition }) => definition.name);
  expect(new Set(names).size).toBe(34);
  expect(names).toMatchSnapshot();
  const uris = resourcesModule.resources.map(({ uri }) => uri);
  expect(new Set(uris).size).toBe(5);
  expect(uris).toMatchSnapshot();
});

test("news defaults to all, newest first, limited to ten", async () => {
  const getNews = jest.fn(async () =>
    Array.from({ length: 12 }, (_, i) => ({
      id: String(i),
      publishedAt: new Date(2026, 0, i + 1),
    })),
  );
  const result = await call("get_news", { getNews });
  expect(getNews).toHaveBeenCalledWith({ tab: "all" });
  const news = JSON.parse(result.content[0].text);
  expect(news).toHaveLength(10);
  expect(news[0].id).toBe("11");
  expect(news[9].id).toBe("2");
});

test("MCP filters news by exact category before sorting and limiting", async () => {
  const getNews = jest.fn(async () => [
    { title: "Beta", category: "School" },
    { title: "Alpha", category: "school", menuName: "School" },
    { title: "Apple", category: "School" },
  ]);
  const result = await call(
    "get_news",
    { getNews },
    {
      category: "School",
      tab: "mentor",
      sort: "title-asc",
      limit: 1,
    },
  );
  expect(getNews).toHaveBeenCalledWith({ tab: "mentor" });
  expect(JSON.parse(result.content[0].text)).toEqual([
    { title: "Apple", category: "School" },
  ]);
});

test("news detail is read-only by default", async () => {
  const api = {
    getNewsDetail: jest.fn(async () => ({ title: "News" })),
    markNewsAsRead: jest.fn(),
  };
  const result = await call("get_news_detail", api, { newsId: "23" });
  expect(JSON.parse(result.content[0].text)).toEqual({ title: "News" });
  expect(api.markNewsAsRead).not.toHaveBeenCalled();
  await call("get_news_detail", api, { newsId: "23", markAsRead: true });
  expect(api.markNewsAsRead).toHaveBeenCalledWith("23");
});

test("marking multiple articles reports both successes and failures", async () => {
  const markNewsAsRead = jest
    .fn()
    .mockRejectedValueOnce(new Error("unavailable"));
  const result = await call(
    "mark_news_as_read",
    { markNewsAsRead },
    { ids: ["3", "4"] },
  );
  expect(result.content[0].text).toContain(
    "Successfully marked 1 news article(s) as read: 4",
  );
  expect(result.content[0].text).toContain("- 3: unavailable");
});

test("courses filter by year, grade and curriculum before summarizing", async () => {
  const filters = { grade: 2, semester: "2025", category: "数学" };
  const course = {
    grade: "2年次",
    termYear: 2025,
    curriculumName: "数学",
    isCompleted: true,
  };
  const getRequiredCourses = async () => [
    course,
    { ...course, grade: "1年次" },
    { ...course, curriculumName: "英語", subjectName: "数学" },
    { ...course, termYear: 2024 },
  ];
  const result = await call(
    "get_required_courses",
    { getRequiredCourses },
    filters,
  );
  expect(JSON.parse(result.content[0].text)).toEqual({
    totalCourses: 1,
    filters,
    courses: [course],
    coursesByGrade: { "2年次": 1 },
    coursesByCurriculum: { 数学: 1 },
    completedCourses: 1,
    inProgressCourses: 0,
  });
});

test("portal options map to API names and html_only returns plain HTML", async () => {
  const getDesignatedSchoolPageHtml = jest.fn(async () => "<main/>");
  const result = await call(
    "get_designated_school",
    { getDesignatedSchoolPageHtml },
    {
      html_only: true,
      school_types: [1, 2],
      school_name_exact: false,
      school_name: "Demo",
    },
  );
  expect(getDesignatedSchoolPageHtml).toHaveBeenCalledWith(
    expect.objectContaining({
      schoolTypes: [1, 2],
      schoolNameExact: false,
      schoolName: "Demo",
    }),
  );
  expect(result.content).toEqual([{ type: "text", text: "<main/>" }]);
});

test("screenshot returns metadata followed by the image", async () => {
  const getStudentCardScreenshot = async () => ({
    path: "demo.png",
    base64: "ZGVtbw==",
  });
  const { content } = await call("get_student_card_screenshot", {
    getStudentCardScreenshot,
  });
  expect(JSON.parse(content[0].text).filePath).toBe("demo.png");
  expect(content[1]).toEqual({
    type: "image",
    mimeType: "image/png",
    data: "ZGVtbw==",
  });
});

test("authentication recommendations use structured status", async () => {
  const getAuthStatus = jest.fn(() => ({
    httpLength: 0,
    trpcLength: 0,
    authenticated: false,
    synchronized: false,
    nextAuthLength: 0,
  }));
  const result = await call("verify_authentication", {
    getAuthStatus,
    refreshSession: jest.fn(),
  });
  expect(result.content[0].text).toContain("Run interactive_login");
  expect(getAuthStatus).toHaveBeenCalledTimes(1);
});
