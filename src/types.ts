export * from "./types/account.js";
export * from "./types/calendar.js";
export * from "./types/courses.js";
export * from "./types/news.js";
export * from "./types/navigation.js";
export * from "./types/schooling.js";
export * from "./types/designated-school.js";

export interface NLobbyApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}
