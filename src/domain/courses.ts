import type { NLobbyRequiredCourse } from "../types.js";

interface CourseFilters {
  grade?: number | string;
  semester?: string;
  category?: string;
  includeAlternateFields?: boolean;
}

export function filterCourses(
  courses: readonly NLobbyRequiredCourse[],
  { grade, semester, category, includeAlternateFields }: CourseFilters,
): NLobbyRequiredCourse[] {
  const gradeNumber = typeof grade === "string" ? parseInt(grade, 10) : grade;
  const gradeLabel =
    gradeNumber === undefined || Number.isNaN(gradeNumber)
      ? grade
      : `${gradeNumber}年次`;
  const query = category?.toLowerCase();

  return courses.filter((course) => {
    if (
      gradeLabel &&
      course.grade !== gradeLabel &&
      !(includeAlternateFields && String(course.grade) === grade)
    ) {
      return false;
    }

    if (
      semester &&
      !course.termYear?.toString().includes(semester) &&
      !(includeAlternateFields && String(course.term) === semester)
    ) {
      return false;
    }

    return (
      !query ||
      course.curriculumName?.toLowerCase().includes(query) ||
      (includeAlternateFields &&
        course.subjectName?.toLowerCase().includes(query))
    );
  });
}

export function countCoursesBy(
  courses: readonly NLobbyRequiredCourse[],
  field: "grade" | "curriculumName",
): Record<string, number> {
  const counts = new Map<string, number>();
  for (const course of courses) {
    const label = course[field] || "Unknown";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return Object.fromEntries(counts);
}
