import { CalendarType, type CalendarDateRange } from "../types.js";

export function getCalendarType(value?: string): CalendarType {
  return value === "school" ? CalendarType.SCHOOL : CalendarType.PERSONAL;
}

export function resolveCalendarRange({
  period,
  from,
  to,
}: {
  period?: string;
  from?: string;
  to?: string;
}): CalendarDateRange | undefined {
  if (period) {
    switch (period) {
      case "today":
        return createSingleDayRange(new Date());
      case "week":
        return createWeekDateRange();
      case "month":
        return createMonthDateRange();
      default:
        throw new Error('Invalid period. Use "today", "week", or "month".');
    }
  }
  if (!from) return undefined;
  return to ? createDateRange(from, to) : createSingleDayRange(from);
}

export function createDateRange(
  fromDate: string | Date,
  toDate: string | Date,
): CalendarDateRange {
  const from = typeof fromDate === "string" ? new Date(fromDate) : fromDate;
  const to = typeof toDate === "string" ? new Date(toDate) : toDate;

  if (isNaN(from.getTime()) || isNaN(to.getTime())) {
    throw new Error("Invalid date format provided");
  }

  const diffTime = to.getTime() - from.getTime();
  const diffDays = diffTime / (1000 * 60 * 60 * 24);

  if (diffDays < 1) {
    throw new Error(
      'To date must be at least 1 day after from date. For single day queries, use period="today" or single from_date parameter.',
    );
  }

  return { from, to };
}

export function createSingleDayRange(date: string | Date): CalendarDateRange {
  const targetDate = typeof date === "string" ? new Date(date) : date;

  if (isNaN(targetDate.getTime())) {
    throw new Error("Invalid date format provided");
  }

  const from = new Date(targetDate);
  from.setHours(0, 0, 0, 0);

  const to = new Date(targetDate);
  to.setHours(23, 59, 59, 999);

  return { from, to };
}

export function createWeekDateRange(
  startDate?: string | Date,
): CalendarDateRange {
  const start = startDate
    ? typeof startDate === "string"
      ? new Date(startDate)
      : startDate
    : new Date();

  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);

  return { from: start, to: end };
}

export function createMonthDateRange(
  year?: number,
  month?: number,
): CalendarDateRange {
  const now = new Date();
  const targetYear = year || now.getFullYear();
  const targetMonth = month !== undefined ? month : now.getMonth();

  const from = new Date(targetYear, targetMonth, 1, 0, 0, 0, 0);
  const to = new Date(targetYear, targetMonth + 1, 0, 23, 59, 59, 999);

  return { from, to };
}
