import { CalendarType } from "../types.js";
import type { ApiContext } from "./context.js";
import { isExamDay } from "./courses.js";
import { getSchedule } from "./schedule.js";

const dayMs = 86400000;

export async function checkExamDay(ctx: ApiContext, date?: string) {
  const day =
    date ?? new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const utc = new Date(day + "T00:00:00Z");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(utc.getTime()) ||
    utc.toISOString().slice(0, 10) !== day
  ) {
    throw new Error("Expected a valid date in YYYY-MM-DD format.");
  }

  const from = new Date(day + "T00:00:00+09:00");
  const to = new Date(from.getTime() + dayMs - 1);
  // Exam day mode and personal calendar entries are independent signals.
  const [mode, personal] = await Promise.allSettled([
    isExamDay(ctx, utc),
    getSchedule(ctx, CalendarType.PERSONAL, { from, to }),
  ]);
  const errors: string[] = [];
  if (mode.status === "rejected")
    errors.push(`exam.isExamDay: ${mode.reason?.message ?? "unavailable"}`);
  if (personal.status === "rejected")
    errors.push(
      `Personal calendar: ${personal.reason?.message ?? "unavailable"}`,
    );
  if (errors.length === 2)
    throw new Error(`Exam status unknown. ${errors.join(" / ")}`);

  const examDayMode = mode.status === "fulfilled" ? mode.value : null;
  const matches =
    personal.status === "fulfilled"
      ? personal.value
          .filter(
            (event) =>
              event.type === "exam" &&
              event.startTime <= to &&
              event.endTime >= from,
          )
          .map(({ id, title, startTime, endTime }) => ({
            id,
            title,
            startTime,
            endTime,
          }))
      : null;
  const hasSignal = examDayMode === true || !!matches?.length;
  return {
    date: day,
    isExamDay: hasSignal ? true : null,
    assessment: hasSignal ? "indicated" : "unknown",
    examDayMode,
    personalCalendarMatches: matches,
    errors,
    notice:
      "These sources cannot confirm or rule out an assigned venue exam. Check your personal exam notice or admission ticket.",
  };
}
