import { type CourseLevel } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { LANGUAGE_AIMS } from "./language-aims";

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
 * Where a learner past A1 starts among a band's chapters, given each one's levels in course order:
 * how many they pass over. It's the A2 chapter that leaves the fewest chapters on the wrong side, A2
 * ones passed over and A1 ones ahead, the later on a tie, so one chapter tagged wrong never drags the
 * start down to what they can already do. The band's first is always passed: it's the first meeting.
 * With no A2 chapter past it, they pass every A1 one and start on the next, tagged or not.
 */
export function countPassedChapters(chapters: readonly (readonly CefrLevel[])[]): number {
  const countWrong = (passed: number) =>
    chapters.filter((levels, index) => levels.includes(index < passed ? "A2" : "A1")).length;

  const starts = chapters.flatMap((levels, index) =>
    index > 0 && levels.includes("A2") ? [{ index, wrong: countWrong(index) }] : [],
  );

  const fewest = Math.min(...starts.map((start) => start.wrong));
  const best = starts.findLast((start) => start.wrong === fewest);

  return best?.index ?? Math.max(1, chapters.findLastIndex((levels) => levels.includes("A1")) + 1);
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
