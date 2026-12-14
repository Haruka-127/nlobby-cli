export interface NLobbyAnnouncement {
  id: string;
  title: string;
  content?: string;
  publishedAt: Date;
  category: string;
  priority: "low" | "medium" | "high";
  targetAudience: ("student" | "parent" | "staff")[];
  menuName?: string;
  isImportant?: boolean;
  isRead?: boolean;
  isUnread?: boolean;
  isByMentor?: boolean;
  url?: string;
}

export interface NLobbyNewsDetail {
  id: string;
  microCmsId?: string;
  title: string;
  content: string; // HTML content
  description?: string; // Plain text description
  publishedAt: Date;
  menuName: string[];
  isImportant: boolean;
  isByMentor: boolean;
  attachments?: {
    href: string;
    fileName: string;
    downloadFileName: string;
  }[];
  relatedEvents?: {
    microCmsId: string;
    dateTimes: string[];
    deadlineDate?: string;
    cardMake: {
      href: string;
      category: string;
      title: string;
    };
    chips: {
      label: string;
      color: string;
    }[];
    imgObject?: {
      url: string;
      alt: string;
    };
  }[];
  targetUserQueryId?: string;
  url: string;
}

// News data parsing types
export interface NewsData {
  id?: string;
  microCmsId?: string;
  title?: string;
  description?: string;
  publishedAt?: string;
  menuName?: string[];
  isImportant?: boolean;
  isByMentor?: boolean;
  attachments?: NLobbyNewsDetail["attachments"];
  relatedEvents?: NLobbyNewsDetail["relatedEvents"];
  targetUserQueryId?: string;
  [key: string]: unknown;
}

// News item transformation types
export interface NewsItem {
  id?: string | number;
  title?: string;
  name?: string;
  subject?: string;
  heading?: string;
  content?: string;
  description?: string;
  body?: string;
  text?: string;
  summary?: string;
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  date?: string;
  category?: string;
  menuName?: string;
  type?: string;
  classification?: string;
  isImportant?: boolean;
  important?: boolean;
  priority?: string;
  isRead?: boolean;
  isUnread?: boolean;
  urgent?: boolean;
  minor?: boolean;
  targetAudience?: string[];
  [key: string]: unknown;
}

// Unread news info types
export interface UnreadNewsItem {
  id: string;
  microCmsId: string;
  menuName: string[];
  title: string;
  isImportant: boolean;
  isByMentor: boolean;
  isRead: boolean;
  publishedAt?: string;
  updatedAt?: string;
  description?: string;
}

export interface UnreadNewsInfo {
  totalCount: number;
  byMentorNewsCount: number;
  hasImportantNews: boolean;
  unreadNews: UnreadNewsItem[];
  page: number;
  limit: number;
  availableCount: number;
  returnedCount: number;
  nextPage: number | null;
  partial: boolean;
  warnings: string[];
  bodyErrors: { id: string; error: string }[];
}
