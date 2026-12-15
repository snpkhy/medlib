import type {
  Catalog,
  ExamMeta,
  LocalText,
  Question,
  QuestionText,
  SubjectMeta,
  TopicMeta,
} from "@medlib/shared";

export type {
  Catalog,
  Course,
  ExamMeta,
  LocalText,
  Question,
  QuestionText,
  SubjectMeta,
  TopicData,
  TopicMeta,
} from "@medlib/shared";

export type Lang = "uk" | "en";

export { COURSES } from "@medlib/shared";

/** Picks the text for a language, falling back to Ukrainian. */
export function loc(text: LocalText | string, lang: Lang): string {
  if (typeof text === "string") return text;
  return (lang === "en" ? text.en : undefined) ?? text.uk;
}

export function questionText(q: Question, lang: Lang): QuestionText {
  return lang === "en" && q.en ? q.en : q;
}

export function qid(subjectId: string, topicId: string, n: string): string {
  return `${subjectId}/${topicId}/${n}`;
}

export function topicQids(subjectId: string, topic: TopicMeta): string[] {
  return topic.ns.map((n) => qid(subjectId, topic.id, n));
}

export function subjectQids(subject: SubjectMeta): string[] {
  return subject.topics.flatMap((t) => topicQids(subject.id, t));
}

/** Subjects of an exam, in catalog order. */
export function examSubjects(catalog: Catalog, exam: ExamMeta): SubjectMeta[] {
  return catalog.subjects.filter((s) => exam.subjects.includes(s.id));
}

// ---------- 3D atlas ----------

export type PartType = "bone" | "joint" | "muscle" | "ligament" | "tendon";

export interface ModelMeta {
  id: string;
  title: LocalText;
  /** Number of named parts. */
  parts: number;
  types: PartType[];
  /** Size of the model file. */
  bytes: number;
}

export interface ModelPart {
  id: string;
  type: PartType;
  /** Latin name. */
  la: string;
  uk: string;
  en: string;
}

export interface ExternalGroup {
  title: LocalText;
  items: { id: string; title: LocalText }[];
}
