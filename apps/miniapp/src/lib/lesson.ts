/**
 * Topic lessons on the website: an editor writes a lesson in the admin, a student reads it and
 * only then takes the topic's test. A topic without a lesson, and every topic in the Telegram
 * Mini App, opens its test right away.
 */
import type { State } from "./progress";
import type { TopicMeta } from "./types";

/** What tapping a topic opens. */
export type TopicEntry = "lesson" | "test";

export function topicEntry(inTelegram: boolean, topic: Pick<TopicMeta, "lesson">): TopicEntry {
  return !inTelegram && topic.lesson ? "lesson" : "test";
}

export function lessonPath(subjectId: string, topicId: string): string {
  return `/subjects/${subjectId}/${topicId}`;
}

/** Reads `/subjects/<subjectId>/<topicId>`; null for any other route. */
export function parseLessonPath(route: string): { subjectId: string; topicId: string } | null {
  const match = /^\/subjects\/([^/]+)\/([^/]+)$/.exec(route);
  if (!match) return null;
  const [, subjectId = "", topicId = ""] = match;
  return { subjectId, topicId };
}

/** How a topic's lesson is remembered in the saved progress. */
export function lessonKey(subjectId: string, topicId: string): string {
  return `${subjectId}/${topicId}`;
}

export function hasRead(state: State, subjectId: string, topicId: string): boolean {
  return state.read.includes(lessonKey(subjectId, topicId));
}

/** Marks a lesson as read; the test of the topic is then open straight from the lesson page. */
export function markRead(state: State, subjectId: string, topicId: string): State {
  const key = lessonKey(subjectId, topicId);
  return state.read.includes(key) ? state : { ...state, read: [...state.read, key] };
}
