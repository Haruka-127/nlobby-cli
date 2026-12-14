import { randomUUID, createHash } from "node:crypto";
import { SessionManager } from "../auth/session.js";
import { lobbyOrigin, parseCookieFile } from "../auth/cookie-file.js";
import { HttpClient } from "../http-client.js";
import fsSync from "node:fs";
import os from "node:os";
import path from "node:path";
import { CONFIG } from "../config.js";
import { NextAuthHandler } from "../auth/nextauth.js";
import { TRPCClient } from "../trpc-client.js";
import type { ApiContext } from "./context.js";
import { formatAuthStatus, getAuthStatus } from "../auth/status.js";
import type {
  NLobbySession,
  CalendarDateRange,
  CalendarType,
  DesignatedSchoolSearchOptions,
} from "../types.js";
import * as account from "./account.js";
import * as courses from "./courses.js";
import * as designatedSchool from "./designated-school.js";
import { checkExamDay } from "./exam.js";
import * as health from "./health.js";
import * as navigation from "./navigation.js";
import * as news from "./news.js";
import * as schedule from "./schedule.js";
import * as schooling from "./schooling.js";
import { getStudentCardScreenshot } from "./student-card.js";

const origin = new URL(CONFIG.nlobby.baseUrl).origin;
const sessionName =
  origin === lobbyOrigin
    ? "session"
    : "session-" +
      createHash("sha256").update(origin).digest("hex").slice(0, 16);
const SESSION_FILE = path.join(os.homedir(), ".nlobby", sessionName);

function loadSessionFromDisk(file = SESSION_FILE): string | null {
  try {
    return fsSync.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

function saveSessionToDisk(cookies: string, file = SESSION_FILE): void {
  fsSync.mkdirSync(path.dirname(file), {
    recursive: true,
    mode: 0o700,
  });
  const tmp = file + "." + randomUUID();
  try {
    fsSync.writeFileSync(tmp, cookies, {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600,
    });
    fsSync.renameSync(tmp, file);
  } finally {
    fsSync.rmSync(tmp, { force: true });
  }
}

function sessionStorage(cookieFile?: string) {
  if (!cookieFile)
    return { read: loadSessionFromDisk, write: saveSessionToDisk };
  if (origin !== lobbyOrigin)
    throw new Error("Cookie exports require the official N Lobby origin.");
  const text = fsSync.readFileSync(cookieFile, "utf8");
  // Changing the mounted export must never reuse another account's cached login.
  const cache =
    SESSION_FILE + "-" + createHash("sha256").update(text).digest("hex");
  const initial = loadSessionFromDisk(cache) ?? parseCookieFile(text);
  return {
    read: () => loadSessionFromDisk(cache) ?? initial,
    write: (header: string) => saveSessionToDisk(header, cache),
  };
}

export class NLobbyApi implements ApiContext {
  httpClient: HttpClient;
  nextAuth: NextAuthHandler;
  trpcClient: TRPCClient;
  readonly sessions: SessionManager;
  private session: NLobbySession | null = null;

  constructor() {
    this.nextAuth = new NextAuthHandler();
    this.trpcClient = new TRPCClient(
      this.nextAuth,
      () => this.sessions.beforeRequest(),
      () => this.refreshSession(),
    );

    this.httpClient = new HttpClient({
      baseURL: CONFIG.nlobby.baseUrl,
      timeout: 10000,
      refreshSession: () => this.refreshSession(),
      headers: {
        "Content-Type": "application/json",
        "User-Agent": CONFIG.userAgent,
      },
    });

    this.sessions = new SessionManager(
      sessionStorage(process.env.NLOBBY_COOKIE_FILE),
      (header) => this.setCookiesInternal(header),
    );
    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    this.httpClient.interceptors.request.use(async (config) => {
      if (new URL(config.url).origin !== origin)
        throw new Error("Only N Lobby requests are supported.");
      if (this.session) {
        config.headers["Authorization"] = `Bearer ${this.session.accessToken}`;
        return config;
      }

      await this.sessions.beforeRequest();
      config.headers.Cookie = this.httpClient.defaults.headers.Cookie;
      const sessionToken = this.nextAuth.getSessionToken();
      if (sessionToken) {
        config.headers["Authorization"] = `Bearer ${sessionToken}`;
      }

      const csrfToken = this.nextAuth.getCsrfHeaderValue();
      if (csrfToken) {
        config.headers["X-CSRF-Token"] = csrfToken;
      }

      return config;
    });

    this.httpClient.interceptors.response.use(
      (response) => response,
      async (error): Promise<never> => {
        if (
          error instanceof Error &&
          "response" in error &&
          (error as { response?: { status?: number } }).response?.status ===
            401 &&
          this.session
        ) {
          throw new Error("Authentication expired. Please re-authenticate.");
        }
        return Promise.reject(error) as never;
      },
    );
  }

  private setCookiesInternal(cookies: string): void {
    if (!cookies || cookies.trim() === "") {
      return;
    }
    this.httpClient.defaults.headers["Cookie"] = cookies;
    this.nextAuth.setCookies(cookies);
    this.trpcClient.setAllCookies(cookies);
  }

  setSession(session: NLobbySession): void {
    this.session = session;
  }

  setCookies(cookies: string, persist = false) {
    if (process.env.NLOBBY_COOKIE_FILE)
      throw new Error(
        "Login is configured by NLOBBY_COOKIE_FILE. Replace the file and restart the server to change accounts.",
      );
    return this.sessions.signIn(cookies, persist);
  }

  refreshSession() {
    return this.sessions.refresh();
  }

  getAuthStatus() {
    return getAuthStatus(this);
  }

  getCookieStatus(): string {
    return formatAuthStatus(this.getAuthStatus());
  }

  // ---- News ----
  getNews(options?: news.NewsListOptions) {
    return news.getNews(this, options);
  }

  getNewsDetail(newsId: string) {
    return news.getNewsDetail(this, newsId);
  }

  markNewsAsRead(id: string) {
    return news.markNewsAsRead(this, id);
  }

  getUnreadNewsInfo(options?: news.UnreadOptions) {
    return news.getUnreadNewsInfo(this, options);
  }

  downloadNewsAttachment(
    newsId: string,
    attachmentIndex: number = 0,
    outputDir: string = ".",
  ) {
    return news.downloadNewsAttachment(
      this,
      newsId,
      attachmentIndex,
      outputDir,
    );
  }

  // ---- Schedule ----
  getSchedule(calendarType: CalendarType, dateRange?: CalendarDateRange) {
    return schedule.getSchedule(this, calendarType, dateRange);
  }

  getGoogleCalendarEvents(
    calendarType: CalendarType,
    dateRange?: CalendarDateRange,
  ) {
    return schedule.getGoogleCalendarEvents(this, calendarType, dateRange);
  }

  getScheduleByDate(date?: string) {
    return schedule.getScheduleByDate(this, date);
  }

  testCalendarEndpoints(dateRange?: CalendarDateRange) {
    return schedule.testCalendarEndpoints(this, dateRange);
  }

  getLobbyCalendarFilters() {
    return schedule.getLobbyCalendarFilters(this);
  }

  readonly createDateRange = schedule.createDateRange;
  readonly createSingleDayRange = schedule.createSingleDayRange;
  readonly createWeekDateRange = schedule.createWeekDateRange;
  readonly createMonthDateRange = schedule.createMonthDateRange;

  // ---- Courses ----
  getRequiredCourses() {
    return courses.getRequiredCourses(this);
  }

  getLearningResources(subject?: string) {
    return courses.getLearningResources(this, subject);
  }

  checkExamDay(date?: string) {
    return checkExamDay(this, date);
  }

  finishExamDayMode() {
    return courses.finishExamDayMode(this);
  }

  getExamOneTimePassword() {
    return courses.getExamOneTimePassword(this);
  }

  // ---- Account ----
  getUserInfo() {
    return account.getUserInfo(this);
  }

  getAccountInfoFromScript(endpoint: string = "/") {
    return account.getAccountInfoFromScript(this, endpoint);
  }

  getStudentCardScreenshot() {
    return getStudentCardScreenshot(this);
  }

  updateLastAccess() {
    return account.updateLastAccess(this);
  }

  // ---- Schooling ----
  getSchooling() {
    return schooling.getSchooling(this);
  }

  getSchoolingPageHtml() {
    return schooling.getSchoolingPageHtml(this);
  }

  getSchoolingDetail(entryId: string) {
    return schooling.getSchoolingDetail(this, entryId);
  }

  getSchoolingDetailPageHtml(entryId: string) {
    return schooling.getSchoolingDetailPageHtml(this, entryId);
  }

  // ---- Designated school ----
  getDesignatedSchool(options?: DesignatedSchoolSearchOptions) {
    return designatedSchool.getDesignatedSchool(this, options);
  }

  getDesignatedSchoolPageHtml(options?: DesignatedSchoolSearchOptions) {
    return designatedSchool.getDesignatedSchoolPageHtml(this, options);
  }

  // ---- Navigation ----
  getMainNavigations() {
    return navigation.getMainNavigations(this);
  }

  getNotificationMessages() {
    return navigation.getNotificationMessages(this);
  }

  getUserInterests(withIcon: boolean = false) {
    return navigation.getUserInterests(this, withIcon);
  }

  getInterestWeights() {
    return navigation.getInterestWeights(this);
  }

  // ---- Health ----
  healthCheck() {
    return health.healthCheck(this);
  }

  debugConnection(endpoint: string = "/news") {
    return health.debugConnection(this, endpoint);
  }

  testPageContent(endpoint: string = "/news", maxLength: number = 1000) {
    return health.testPageContent(this, endpoint, maxLength);
  }

  testTrpcEndpoint(method: string, params?: unknown) {
    return health.testTrpcEndpoint(this, method, params);
  }
}
