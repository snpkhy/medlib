/** A small client for the content API: public reads and the admin routes the tools use. */
import type { Catalog, Me, TopicData } from "@medlib/shared";
import type { Config } from "./config";

/** An answer of the API that is not a success, with the reason the API gave. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type Fetch = (input: string, init: RequestInit) => Promise<Response>;

export interface ApiClient {
  me(): Promise<Me>;
  catalog(): Promise<Catalog>;
  /** null when the topic does not exist. */
  topic(subjectId: string, topicId: string): Promise<TopicData | null>;
  /** PUT a whole resource to `/v1/admin/<path>`: create or replace. */
  put(path: string[], body: unknown): Promise<void>;
  /** DELETE `/v1/admin/<path>`. */
  remove(path: string[]): Promise<void>;
}

async function reasonOf(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === "string") return body.error;
  } catch {
    // Not JSON: an Access login page or a proxy error.
  }
  return `HTTP ${response.status}`;
}

/**
 * Why a fetch failed. Node says only "fetch failed"; the reason is in `cause`, sometimes as an
 * AggregateError without a message (one error per address tried), so prefer the error code.
 */
function networkReason(err: unknown): string {
  let cause = err instanceof Error && err.cause !== undefined ? err.cause : err;
  if (cause instanceof AggregateError && cause.errors.length > 0) cause = cause.errors[0];
  if (cause instanceof Error) {
    const code = (cause as { code?: unknown }).code;
    if (typeof code === "string") return code;
    if (cause.message) return cause.message;
  }
  return String(cause);
}

export function createClient(config: Config, fetchFn: Fetch = fetch): ApiClient {
  const headers: Record<string, string> = { accept: "application/json" };
  if (config.token) {
    headers["CF-Access-Client-Id"] = config.token.id;
    headers["CF-Access-Client-Secret"] = config.token.secret;
  }

  async function call(method: string, path: string[], body?: unknown): Promise<Response> {
    const url = `${config.apiUrl}/v1/${path.map(encodeURIComponent).join("/")}`;
    const init: RequestInit = {
      method,
      headers: body === undefined ? headers : { ...headers, "content-type": "application/json" },
      // Never follow a redirect: it would carry the service token to another place, and from
      // Access it means "log in", which a script cannot do.
      redirect: "manual",
    };
    if (body !== undefined) init.body = JSON.stringify(body);
    let response: Response;
    try {
      response = await fetchFn(url, init);
    } catch (err) {
      throw new ApiError(
        503,
        `could not reach the API at ${config.apiUrl} (${networkReason(err)}). ` +
          "Is it running, and is MEDLIB_API_URL right?",
      );
    }
    // Node returns the 3xx itself; a browser-style fetch would give an opaque status 0.
    if (response.status === 0 || (response.status >= 300 && response.status < 400)) {
      throw new ApiError(
        401,
        "Cloudflare Access asked for a login: set an allowed service token " +
          "(CF_ACCESS_CLIENT_ID / CF_ACCESS_CLIENT_SECRET)",
      );
    }
    return response;
  }

  async function read<T>(path: string[]): Promise<T> {
    const response = await call("GET", path);
    if (!response.ok) throw new ApiError(response.status, await reasonOf(response));
    return (await response.json()) as T;
  }

  async function write(method: "PUT" | "DELETE", path: string[], body?: unknown): Promise<void> {
    const response = await call(method, ["admin", ...path], body);
    if (!response.ok) throw new ApiError(response.status, await reasonOf(response));
  }

  return {
    me: () => read<Me>(["admin", "me"]),
    catalog: () => read<Catalog>(["catalog"]),
    async topic(subjectId, topicId) {
      try {
        return await read<TopicData>(["topics", subjectId, topicId]);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
    put: (path, body) => write("PUT", path, body),
    remove: (path) => write("DELETE", path),
  };
}
