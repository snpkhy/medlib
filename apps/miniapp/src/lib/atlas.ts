import type { ModelMeta } from "./types";

/** Sections of the 3D atlas, in the order of an anatomy course. */
export const ATLAS_GROUPS = ["bones", "joints", "muscles"] as const;
export type AtlasGroup = (typeof ATLAS_GROUPS)[number];

/**
 * Which section a BodyParts3D model belongs to. The models come in course order: t01–t09 show
 * bones, t10–t12 joints and t13–t20 muscles. Part types cannot tell this alone: the muscle
 * models show the bones the muscles attach to, and some show no muscle part at all.
 */
const JOINTS = new Set(["t10", "t11", "t12"]);
const FIRST_MUSCLE = 13;

export function atlasGroup(id: string): AtlasGroup {
  if (JOINTS.has(id)) return "joints";
  const n = /^t(\d+)$/.exec(id)?.[1];
  return n !== undefined && Number(n) >= FIRST_MUSCLE ? "muscles" : "bones";
}

/** The models of each section, keeping their order. Every section is present, maybe empty. */
export function groupModels(models: readonly ModelMeta[]): Record<AtlasGroup, ModelMeta[]> {
  const out: Record<AtlasGroup, ModelMeta[]> = { bones: [], joints: [], muscles: [] };
  for (const m of models) out[atlasGroup(m.id)].push(m);
  return out;
}

export function isAtlasGroup(value: unknown): value is AtlasGroup {
  return typeof value === "string" && (ATLAS_GROUPS as readonly string[]).includes(value);
}
