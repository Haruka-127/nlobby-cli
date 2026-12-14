import fetch from "node-fetch";
import { CONFIG } from "../config.js";
import { applySessionCookies } from "./cookie-file.js";

export class SessionError extends Error {
  constructor(
    message: string,
    public readonly reachable: boolean,
    public readonly authenticated: false | null,
  ) {
    super(message);
  }
}

interface SessionStorage {
  read(): string | null;
  write(header: string): void;
}

const expired = () =>
  new SessionError(
    "Sign-in required or session expired. Run nlobby login.",
    true,
    false,
  );

async function requestSession(header: string) {
  const response = await fetch(
    new URL("/api/auth/session", CONFIG.nlobby.baseUrl),
    {
      headers: {
        Accept: "application/json",
        "User-Agent": CONFIG.userAgent,
        ...(header && { Cookie: header }),
      },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    },
  ).catch(() => {
    throw new SessionError("N Lobby session service unreachable.", false, null);
  });
  if (response.status === 401 || response.status === 403) throw expired();
  if (!response.ok)
    throw new SessionError(
      `Session check returned HTTP ${response.status}.`,
      true,
      null,
    );
  const data = await response.json().catch(() => {
    throw new SessionError("Unrecognized session response.", true, null);
  });
  if (
    !data ||
    typeof data !== "object" ||
    !("user" in data) ||
    !data.user ||
    typeof data.user !== "object" ||
    !header ||
    ("error" in data && data.error)
  )
    throw expired();
  const expires =
    "expires" in data && typeof data.expires === "string"
      ? Date.parse(data.expires)
      : undefined;
  if (
    expires !== undefined &&
    (!Number.isFinite(expires) || expires <= Date.now())
  )
    throw expired();
  const updates = response.headers.raw()["set-cookie"] ?? [];
  let next: string;
  try {
    next = applySessionCookies(header, updates);
  } catch {
    throw expired();
  }
  return { header: next, expires, profile: data };
}

type Verified = Awaited<ReturnType<typeof requestSession>>;

export class SessionManager {
  private header: string;
  private persist: boolean;
  private verified?: Verified;
  private refreshAfter = 0;
  private pending?: Promise<Verified>;

  constructor(
    private readonly storage: SessionStorage,
    private readonly apply: (header: string) => void,
    private readonly verify = requestSession,
  ) {
    this.header = storage.read()?.trim() ?? "";
    this.persist = true;
    if (this.header) this.apply(this.header);
  }

  async signIn(header: string, persist: boolean) {
    if (!header.trim() || /[\r\n]/.test(header))
      throw new Error(
        "Invalid cookie header. Use nlobby cookies import for a Netscape file.",
      );
    const checked = await this.verify(header.trim());
    if (persist) this.storage.write(checked.header);
    this.persist = persist;
    this.accept(checked);
    return this.report(checked);
  }

  private accept(checked: Verified) {
    this.header = checked.header;
    this.apply(checked.header);
    this.verified = checked;
    this.refreshAfter = Math.min(
      Date.now() + 5 * 60_000,
      (checked.expires ?? Infinity) - 60_000,
    );
  }

  private report(checked: Verified) {
    return {
      authenticated: true as const,
      reachable: true,
      expires: checked.expires ? new Date(checked.expires).toISOString() : null,
      persisted: this.persist,
    };
  }

  private async check(force: boolean): Promise<Verified> {
    if (!force && this.verified && Date.now() < this.refreshAfter)
      return this.verified;
    if (this.pending) return this.pending;
    const previous = this.header;
    const header = this.persist
      ? (this.storage.read()?.trim() ?? "")
      : previous;
    this.pending = this.verify(header)
      .then((checked) => {
        if (this.header !== previous)
          throw new Error("Login changed during refresh. Retry the request.");
        if (
          this.persist &&
          checked.header !== header &&
          this.storage.read()?.trim() === header
        )
          this.storage.write(checked.header);
        this.accept(checked);
        return checked;
      })
      .finally(() => {
        this.pending = undefined;
      });
    return this.pending;
  }

  async refresh() {
    this.refreshAfter = 0;
    return this.report(await this.check(true));
  }

  async profile() {
    return (await this.check(false)).profile;
  }

  async beforeRequest() {
    if (!this.header && !this.storage.read())
      throw new SessionError(
        "Sign-in required. Run nlobby login.",
        false,
        false,
      );
    await this.check(false);
  }
}
