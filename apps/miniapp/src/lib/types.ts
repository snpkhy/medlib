export type Lang = "uk" | "en";

/** Text in Ukrainian with an optional English version. */
export interface LocalText {
  uk: string;
  en?: string;
}

/** Picks the text for a language, falling back to Ukrainian. */
export function loc(text: LocalText | string, lang: Lang): string {
  if (typeof text === "string") return text;
  return (lang === "en" ? text.en : undefined) ?? text.uk;
}

export interface TopicMeta {
  id: string;
  /** Topic number as shown in the curriculum ("22"), if the title had one. */
  num: string | null;
  title: LocalText;
  /** Question numbers inside the topic, in order. */
  ns: string[];
}

export interface SubjectMeta {
  id: string;
  name: LocalText;
  topics: TopicMeta[];
}

/** A mock exam on the КРОК / STEP tab. */
export interface ExamMeta {
  id: string;
  name: LocalText;
  /** Ids of the subjects the exam draws its questions from. */
  subjects: string[];
}

export interface Catalog {
  subjects: SubjectMeta[];
  exams: ExamMeta[];
}

export interface QuestionText {
  q: string;
  /** Answer options. */
  o: string[];
  /** Explanation for each option. */
  e: string[];
}

export interface Question extends QuestionText {
  /** `<subjectId>/<topicId>/<n>` */
  id: string;
  n: string;
  /** Index of the correct option. */
  a: number;
  /** English version, when the source has one. */
  en?: QuestionText;
}

export interface TopicData {
  id: string;
  subjectId: string;
  num: string | null;
  title: LocalText;
  questions: Question[];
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
