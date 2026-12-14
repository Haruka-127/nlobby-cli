export interface NLobbyUser {
  id: string;
  email: string;
  name: string;
  type: "student" | "parent" | "staff";
  avatar?: string;
}

export interface NLobbySession {
  user: NLobbyUser;
  accessToken: string;
  refreshToken?: string;
  expiresAt: Date;
  sessionToken?: string;
  csrfToken?: string;
  callbackUrl?: string;
}

export interface NLobbyAccountInfo {
  name: string | null;
  email: string | null;
  role: string | null;
  image?: string | null;
  userId?: string;
  studentNo?: string;
  schoolCorporationType?: number;
  grade?: number;
  term?: number;
  isLobbyAdmin?: boolean;
  firstLoginFlg?: number;
  kmsLoginSuccess?: boolean;
  staffDepartments?: unknown[];
  studentOrganizations?: unknown[];
  rawSession?: unknown;
}
