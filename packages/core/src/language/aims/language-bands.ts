import { type CourseLevel } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { LANGUAGE_AIMS, type LanguageStart } from "./language-aims";

/** A language graph files A1 and A2 situations as beginner, B1 and B2 intermediate, C1 and C2 advanced. */
export const AIM_BANDS: Readonly<Record<CefrLevel, CourseLevel>> = {
  A1: "beginner",
  A2: "beginner",
  B1: "intermediate",
  B2: "intermediate",
  C1: "advanced",
  C2: "advanced",
};

/**
 * A learner who starts at A2 passes over its band's A1 situations. One nobody tagged yet stays, since
 * it could be either, unless the band opens on it: that's the first meeting.
 */
export function isBelowStart({
  isBandFirst,
  level,
  start,
}: {
  isBandFirst: boolean;
  level: CefrLevel | null | undefined;
  start: LanguageStart;
}): boolean {
  return start === "A2" && (level ? level === "A1" : isBandFirst);
}

const AIMED_BANDS = [...new Set(LANGUAGE_AIMS.map((aim) => AIM_BANDS[aim]))];

/**
 * Learners share a language graph whatever level they aim for, so it needs situations in every
 * band an aim reaches; otherwise that band's hours have nothing to plan.
 */
export function findMissingLanguageBands(skills: readonly { level: CourseLevel }[]): CourseLevel[] {
  const written = new Set(skills.map((skill) => skill.level));
  return AIMED_BANDS.filter((band) => !written.has(band));
}
