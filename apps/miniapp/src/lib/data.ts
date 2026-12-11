import { contentSource, parseApiUrl } from "./source";
import type { Catalog, ExternalGroup, ModelMeta, ModelPart, Question, TopicData } from "./types";

const base = import.meta.env.BASE_URL;
/** Origin of the content API; null when the app reads the static files. */
export const apiUrl = parseApiUrl(import.meta.env.VITE_CONTENT_API);
const content = contentSource(apiUrl);
const cache = new Map<string, Promise<unknown>>();

/** `path` is relative to the app's base URL, or a full URL. */
function getJson<T>(path: string): Promise<T> {
  let p = cache.get(path) as Promise<T> | undefined;
  if (!p) {
    p = fetch(/^https?:/.test(path) ? path : base + path).then((res) => {
      if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`);
      return res.json() as Promise<T>;
    });
    // Don't cache failures, so a retry can succeed.
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p;
}

export function loadCatalog(): Promise<Catalog> {
  return getJson<Catalog>(content.catalog);
}

/** The address of a lesson's image. */
export function mediaUrl(key: string): string {
  const url = content.media(key);
  return /^https?:/.test(url) ? url : base + url;
}

export function loadTopic(subjectId: string, topicId: string): Promise<TopicData> {
  return getJson<TopicData>(content.topic(subjectId, topicId));
}

/** Loads the questions for the given ids, fetching each topic file once. */
export async function loadQuestions(qids: string[]): Promise<Map<string, Question>> {
  const topics = new Set(qids.map((id) => id.slice(0, id.lastIndexOf("/"))));
  const loaded = await Promise.all(
    [...topics].map((key) => {
      const [subjectId = "", topicId = ""] = key.split("/");
      return loadTopic(subjectId, topicId);
    }),
  );
  const all = new Map<string, Question>();
  for (const t of loaded) for (const q of t.questions) all.set(q.id, q);
  return all;
}

// ---------- 3D atlas ----------

export function loadModels(): Promise<ModelMeta[]> {
  return getJson<{ models: ModelMeta[] }>("models/index.json").then((d) => d.models);
}

export function loadModelParts(modelId: string): Promise<ModelPart[]> {
  return getJson<{ parts: ModelPart[] }>(`models/${modelId}.json`).then((d) => d.parts);
}

export function loadExternalModels(): Promise<ExternalGroup[]> {
  return getJson<{ groups: ExternalGroup[] }>("models/external.json").then((d) => d.groups);
}

export function modelUrl(modelId: string): string {
  return `${base}models/${modelId}.glb`;
}
