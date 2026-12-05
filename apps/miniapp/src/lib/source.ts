/**
 * Where study content comes from: the content API (apps/api) when VITE_CONTENT_API is set at
 * build time, otherwise the static JSON files shipped in public/data. Both have the same shape.
 */

export interface ContentSource {
  /** "api" or "static", for logs and tests. */
  kind: "api" | "static";
  catalog: string;
  topic: (subjectId: string, topicId: string) => string;
  /** Where an image of a lesson is; lessons come only from the API. */
  media: (key: string) => string;
}

const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Checks the configured API origin: https, or http on localhost for development. Returns it
 * without a trailing slash, or null when it is empty. Throws on anything else, so that a wrong
 * value fails the build instead of shipping an app that cannot load its questions.
 */
export function parseApiUrl(value: string | undefined): string | null {
  const raw = (value ?? "").trim();
  if (raw === "") return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`VITE_CONTENT_API is not a URL: "${raw}"`);
  }
  const secure = url.protocol === "https:" || (url.protocol === "http:" && LOCAL.has(url.hostname));
  if (!secure || url.search !== "" || url.hash !== "" || url.username !== "") {
    throw new Error(
      `VITE_CONTENT_API must be an https:// address (http only on localhost): "${raw}"`,
    );
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
}

/** API paths are full URLs; static paths are relative to the app's base URL. */
export function contentSource(apiUrl: string | null): ContentSource {
  const id = encodeURIComponent;
  if (apiUrl) {
    return {
      kind: "api",
      catalog: `${apiUrl}/v1/catalog`,
      topic: (s, t) => `${apiUrl}/v1/topics/${id(s)}/${id(t)}`,
      media: (key) => `${apiUrl}/v1/media/${id(key)}`,
    };
  }
  return {
    kind: "static",
    catalog: "data/index.json",
    topic: (s, t) => `data/${id(s)}/${id(t)}.json`,
    media: (key) => `data/media/${id(key)}`,
  };
}
