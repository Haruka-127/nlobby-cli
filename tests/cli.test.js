import { jest } from "@jest/globals";
import { buildNewsCommand } from "../src/cli/commands/news.js";
import { buildCoursesCommand } from "../src/cli/commands/courses.js";
import { buildCalendarCommand } from "../src/cli/commands/schedule.js";

afterEach(() => jest.restoreAllMocks());

async function runJson(command, args) {
  const output = jest.spyOn(console, "log").mockImplementation(() => {});
  await command
    .exitOverride()
    .parseAsync([...args, "--json"], { from: "user" });
  return JSON.parse(output.mock.calls[0][0]);
}

test("CLI news matches part of a menu name, ignoring case", async () => {
  const items = [
    {
      category: "Other",
      menuName: "High School",
      title: "First",
      isUnread: true,
    },
    { category: "School", title: "Second", isUnread: false },
  ];
  const command = buildNewsCommand({ getNews: async () => items });
  expect(
    await runJson(command, ["list", "--category", "scho", "--unread"]),
  ).toEqual([items[0]]);
});

test("CLI courses accepts the term number and subject name", async () => {
  const course = {
    grade: "2年次",
    termYear: 2026,
    term: 3,
    subjectName: "English",
    curriculumName: "Languages",
  };
  const command = buildCoursesCommand({
    getRequiredCourses: async () => [course],
  });
  expect(
    await runJson(command, [
      "list",
      "--grade",
      "2",
      "--semester",
      "3",
      "--category",
      "eng",
    ]),
  ).toEqual([course]);
});

test("CLI calendar respects period over dates and returns unconverted events", async () => {
  const getGoogleCalendarEvents = jest.fn(async () => [{ summary: "Demo" }]);
  const command = buildCalendarCommand({ getGoogleCalendarEvents });
  expect(
    await runJson(command, [
      "--period",
      "today",
      "--from",
      "invalid",
      "--type",
      "school",
    ]),
  ).toEqual([{ summary: "Demo" }]);
  const [type, { from, to }] = getGoogleCalendarEvents.mock.calls[0];
  expect(type).toBe("school");
  expect(from.toDateString()).toBe(to.toDateString());
});
