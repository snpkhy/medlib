/**
 * Topic lessons: in the browser a topic opens as a lesson built from its own questions
 * (each with the right answer and its explanation), and the test follows the lesson.
 */
import { type Lang, questionText, type TopicData } from "./types";

/** What tapping a topic opens: a lesson first in the browser, the test right away in Telegram. */
export type TopicEntry = "lesson" | "test";

export function topicEntry(inTelegram: boolean): TopicEntry {
  return inTelegram ? "test" : "lesson";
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

export interface LessonOption {
  /** Index of the option in the question. */
  i: number;
  text: string;
  why: string;
}

export interface LessonCard {
  id: string;
  n: string;
  question: string;
  answer: LessonOption;
  /** The wrong options with their explanations, in the source order. */
  others: LessonOption[];
}

/** One card per question of the topic, in the topic's order. */
export function lessonCards(topic: TopicData, lang: Lang): LessonCard[] {
  return topic.questions.map((q) => {
    const text = questionText(q, lang);
    const option = (i: number): LessonOption => ({
      i,
      text: text.o[i] ?? "",
      why: text.e[i] ?? "",
    });
    return {
      id: q.id,
      n: q.n,
      question: text.q,
      answer: option(q.a),
      others: text.o.flatMap((_, i) => (i === q.a ? [] : [option(i)])),
    };
  });
}
