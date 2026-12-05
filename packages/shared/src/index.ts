/** Shared domain types, used by the bot, the content API and the study app. */

export * from "./content";
export * from "./lesson";
export * from "./logs";
export * from "./validate";

export const MATERIAL_TYPES = [
  "lecture",
  "study_guide",
  "tests",
  "presentation",
  "practical",
  "notes",
  "textbook",
  "questions",
] as const;

export type MaterialType = (typeof MATERIAL_TYPES)[number];

export interface Subject {
  id: number;
  slug: string;
  name: string;
  aliases: string[];
  sortOrder: number;
}

export interface Material {
  id: number;
  messageId: number;
  mediaGroupId: string | null;
  fileId: string | null;
  fileUniqueId: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  title: string | null;
  caption: string | null;
  subjectId: number | null;
  course: number | null;
  type: MaterialType | null;
  tags: string[];
  isHidden: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}
