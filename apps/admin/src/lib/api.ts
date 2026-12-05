/** Client for the content API. Admin calls ride on the Cloudflare Access cookie of this host. */
import type { Catalog, TopicData } from "@medlib/shared";

export type Target =
  | { kind: "subjects"; subjectId: string }
  | { kind: "topics"; subjectId: string; topicId: string }
  | { kind: "questions"; subjectId: string; topicId: string; n: string }
  | { kind: "exams"; examId: string };

/** Status 0 means the Access session ended and the request was sent to the sign-in page. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function targetPath(target: Target): string {
  const ids = (() => {
    switch (target.kind) {
      case "subjects":
        return [target.subjectId];
      case "topics":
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
  me(): Promise<{ email: string }>;
  catalog(): Promise<Catalog>;
  topic(subjectId: string, topicId: string): Promise<TopicData>;
  save(target: Target, body: unknown): Promise<void>;
  remove(target: Target): Promise<void>;
}

async function errorFrom(res: Response): Promise<ApiError> {
  // An expired Access session answers with a redirect to the sign-in page.
  if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) {
    return new ApiError(0, "session expired");
  }
  let message = res.statusText || `HTTP ${res.status}`;
  try {
    const body = (await res.json()) as { error?: unknown };
    if (typeof body.error === "string") message = body.error;
  } catch {
    // Not JSON: keep the status text.
  }
  return new ApiError(res.status, message);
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
  };
}
