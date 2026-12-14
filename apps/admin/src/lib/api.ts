/** Client for the content API. Admin calls ride on the Cloudflare Access cookie of this host. */
import type { AdminUser, Catalog, LogLevel, LogPage, Me, Role, TopicData } from "@medlib/shared";

export type Target =
  | { kind: "subjects"; subjectId: string }
  | { kind: "topics"; subjectId: string; topicId: string }
  | { kind: "questions"; subjectId: string; topicId: string; n: string }
  | { kind: "lessons"; subjectId: string; topicId: string }
  | { kind: "exams"; examId: string }
  /** The list of courses of a subject; saved whole, never deleted. */
  | { kind: "courses"; subjectId: string };

/** Status 0 means the Access session ended and the request was sent to the sign-in page. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** For 403 "not a user": the account Access signed in, to tell the editor which one. */
    readonly email?: string,
    /** The id the API gave the request, to find its log entry. */
    readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface UserList {
  owner: string | null;
  users: AdminUser[];
}

export function targetPath(target: Target): string {
  if (target.kind === "courses") {
    return `/v1/admin/subjects/${encodeURIComponent(target.subjectId)}/courses`;
  }
  const ids = (() => {
    switch (target.kind) {
      case "subjects":
        return [target.subjectId];
      case "topics":
      case "lessons":
        return [target.subjectId, target.topicId];
      case "questions":
        return [target.subjectId, target.topicId, target.n];
      case "exams":
        return [target.examId];
    }
  })();
  return `/v1/admin/${target.kind}/${ids.map(encodeURIComponent).join("/")}`;
}

export interface Api {
  me(): Promise<Me>;
  catalog(): Promise<Catalog>;
  topic(subjectId: string, topicId: string): Promise<TopicData>;
  save(target: Target, body: unknown): Promise<void>;
  remove(target: Target): Promise<void>;
  users(): Promise<UserList>;
  saveUser(email: string, role: Role): Promise<void>;
  removeUser(email: string): Promise<void>;
  logs(level: LogLevel | null, before: number | null): Promise<LogPage>;
  /** Uploads an image for a lesson; resolves to the name to put in the lesson text. */
  upload(file: Blob): Promise<string>;
}

/** Where the admin and the app load an uploaded image from. */
export function mediaPath(key: string): string {
  return `/v1/media/${encodeURIComponent(key)}`;
}

export function logsPath(level: LogLevel | null, before: number | null): string {
  const query = new URLSearchParams();
  if (level) query.set("level", level);
  if (before !== null) query.set("before", String(before));
  const text = query.toString();
  return text ? `/v1/admin/logs?${text}` : "/v1/admin/logs";
}

export function userPath(email: string): string {
  return `/v1/admin/users/${encodeURIComponent(email)}`;
}

async function errorFrom(res: Response): Promise<ApiError> {
  // An expired Access session answers with a redirect to the sign-in page.
  if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) {
    return new ApiError(0, "session expired");
  }
  let message = res.statusText || `HTTP ${res.status}`;
  let email: string | undefined;
  try {
    const body = (await res.json()) as { error?: unknown; email?: unknown };
    if (typeof body.error === "string") message = body.error;
    if (typeof body.email === "string") email = body.email;
  } catch {
    // Not JSON: keep the status text.
  }
  return new ApiError(res.status, message, email, res.headers.get("x-request-id") ?? undefined);
}

export function createApi(fetchFn: typeof fetch = (...args) => fetch(...args)): Api {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetchFn(path, {
      ...init,
      // Edits must show at once, so skip the minute of caching the public routes allow.
      cache: "no-store",
      // fetch sends cookies to its own origin by default, which carries the Access session.
      redirect: "manual",
    });
    if (!res.ok) throw await errorFrom(res);
    return (await res.json()) as T;
  }

  return {
    me: () => request("/v1/admin/me"),
    catalog: () => request("/v1/catalog"),
    topic: (subjectId, topicId) =>
      request(`/v1/topics/${encodeURIComponent(subjectId)}/${encodeURIComponent(topicId)}`),
    async save(target, body) {
      await request(targetPath(target), {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    },
    async remove(target) {
      await request(targetPath(target), { method: "DELETE" });
    },
    users: () => request("/v1/admin/users"),
    async saveUser(email, role) {
      await request(userPath(email), {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role }),
      });
    },
    async removeUser(email) {
      await request(userPath(email), { method: "DELETE" });
    },
    logs: (level, before) => request(logsPath(level, before)),
    async upload(file) {
      const { key } = await request<{ key: string }>("/v1/admin/media", {
        method: "POST",
        headers: { "content-type": file.type },
        body: file,
      });
      return key;
    },
  };
}
