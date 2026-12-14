export interface NLobbyScheduleItem {
  id: string;
  title: string;
  description?: string;
  startTime: Date;
  endTime: Date;
  location?: string;
  type: "class" | "event" | "meeting" | "exam";
  participants?: string[];
}

// Google Calendar API types
export enum CalendarType {
  PERSONAL = "personal",
  SCHOOL = "school",
}

export interface GoogleCalendarDateTime {
  date?: string; // YYYY-MM-DD format for all-day events
  dateTime?: string; // ISO 8601 format with timezone
  timeZone?: string;
}

export interface GoogleCalendarAttendee {
  email: string;
  displayName?: string;
  organizer?: boolean;
  self?: boolean;
  responseStatus: "needsAction" | "declined" | "tentative" | "accepted";
  comment?: string;
  optional?: boolean;
}

export interface GoogleCalendarCreator {
  email: string;
  displayName?: string;
  self?: boolean;
}

export interface GoogleCalendarReminder {
  useDefault: boolean;
  overrides?: Array<{
    method: "email" | "popup";
    minutes: number;
  }>;
}

export interface GoogleCalendarConferenceData {
  entryPoints?: Array<{
    entryPointType: "video" | "phone" | "more";
    uri: string;
    label?: string;
    meetingCode?: string;
    passcode?: string;
    regionCode?: string;
  }>;
  conferenceSolution?: {
    key: { type: string };
    name: string;
    iconUri?: string;
  };
  conferenceId?: string;
  notes?: string;
  parameters?: Record<string, unknown>;
}

export interface GoogleCalendarEvent {
  kind: string;
  etag: string;
  id: string;
  status: "confirmed" | "tentative" | "cancelled";
  htmlLink: string;
  created: string;
  updated: string;
  summary: string;
  description?: string;
  location?: string;
  creator: GoogleCalendarCreator;
  organizer: GoogleCalendarCreator;
  start: GoogleCalendarDateTime;
  end: GoogleCalendarDateTime;
  recurringEventId?: string;
  originalStartTime?: GoogleCalendarDateTime;
  visibility?: "default" | "public" | "private" | "confidential";
  iCalUID: string;
  sequence: number;
  attendees?: GoogleCalendarAttendee[];
  guestsCanInviteOthers?: boolean;
  guestsCanSeeOtherGuests?: boolean;
  guestsCanModify?: boolean;
  reminders: GoogleCalendarReminder;
  eventType: "default" | "outOfOffice" | "focusTime";
  conferenceData?: GoogleCalendarConferenceData;
  extendedProperties?: {
    private?: Record<string, string>;
    shared?: Record<string, string>;
  };
  attachments?: Array<{
    fileUrl: string;
    title: string;
    mimeType?: string;
    iconLink?: string;
    fileId?: string;
  }>;
}

export interface CalendarDateRange {
  from: Date;
  to: Date;
}

// Calendar event types for conversion
export interface CalendarEvent {
  id?: string;
  microCmsId?: string;
  summary?: string;
  title?: string;
  description?: string;
  location?: string;
  start?: {
    dateTime?: string;
    date?: string;
  };
  end?: {
    dateTime?: string;
    date?: string;
  };
  startDateTime?: string;
  endDateTime?: string;
  attendees?: Array<{
    email: string;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}

// API response data types
export interface CalendarApiResponse {
  result?: {
    data?: {
      gcal?: GoogleCalendarEvent[];
      lcal?: GoogleCalendarEvent[];
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
  data?: {
    gcal?: GoogleCalendarEvent[];
    lcal?: GoogleCalendarEvent[];
    [key: string]: unknown;
  };
  gcal?: GoogleCalendarEvent[];
  [key: string]: unknown;
}

// Lobby calendar filter types
export interface LobbyCalendarFilter {
  id: string;
  label: string;
  color: string;
}
