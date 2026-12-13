/** Study content: subjects, topics, questions and mock exams, shared by the API and the app. */

/** Text in Ukrainian with an optional English version. */
export interface LocalText {
  uk: string;
  en?: string;
}

export interface TopicMeta {
  id: string;
  /** Topic number as shown in the curriculum ("22"), if the title had one. */
  num: string | null;
  title: LocalText;
  /** Question numbers inside the topic, in order. */
  ns: string[];
  /** Present when the topic has a lesson to read before its test (content API only). */
  lesson?: true;
}

/** Years of study a subject can be taught on. */
export const COURSES = [1, 2, 3, 4, 5, 6] as const;
export type Course = (typeof COURSES)[number];

export interface SubjectMeta {
  id: string;
  name: LocalText;
  /**
   * The courses the subject is taught on, in order (content API only). Absent when an editor has
   * not put it on any course yet, and always absent in the app's static files.
   */
  courses?: Course[];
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
  /** The lesson to read before the test, in the syntax of lesson.ts (content API only). */
  lesson?: LocalText;
}
