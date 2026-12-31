import { type ChapterLesson } from "./chapter-turns";
import { type PlannerLesson } from "./plan-units";

/**
 * The language chapters that end on a scene, which plays what their other lessons taught. Each is
 * studied whole and in its own order, whatever asked for one of its lessons.
 */
export function listSituations(
  lessons: readonly Pick<PlannerLesson, "chapterId" | "scene">[],
): ReadonlySet<string> {
  return new Set(
    lessons.flatMap(({ chapterId, scene }) => (scene && chapterId ? [chapterId] : [])),
  );
}

/**
 * Whether the path was saved with only part of a situation. Its other lessons go before its scene,
 * so what the learner hasn't reached is cut into stages again.
 */
export function completesSituation({
  lessons,
  saved,
  situations,
}: {
  lessons: readonly Pick<ChapterLesson, "chapterId" | "key">[];
  saved: readonly Pick<ChapterLesson, "chapterId" | "key">[];
  situations: ReadonlySet<string>;
}): boolean {
  const keys = new Set(saved.map((item) => item.key));
  const held = new Set(saved.map((item) => item.chapterId));

  return lessons.some(
    ({ chapterId, key }) =>
      chapterId !== null && situations.has(chapterId) && held.has(chapterId) && !keys.has(key),
  );
}
