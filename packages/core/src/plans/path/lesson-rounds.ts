import { type PathItem } from "./path-item";
import { type PlannerLesson, type QueueUnit } from "./plan-units";

/** By unit key, its round: a situation two topics share is studied in the earlier one's. */
function listUnitRounds({
  situations,
  units,
}: {
  situations: ReadonlySet<string>;
  units: readonly QueueUnit[];
}): Map<string, number> {
  const earliest = new Map<string, number>();

  for (const { chapterId, round } of units) {
    if (chapterId && situations.has(chapterId)) {
      earliest.set(chapterId, Math.min(round, earliest.get(chapterId) ?? round));
    }
  }

  return new Map(units.map((unit) => [unit.key, earliest.get(unit.chapterId ?? "") ?? unit.round]));
}

export function createRoundOf({
  lessons,
  situations,
  topicRounds,
  units,
}: {
  lessons: readonly Pick<PlannerLesson, "courseOrder" | "lessonId">[];
  situations: ReadonlySet<string>;
  topicRounds: ReadonlyMap<string, number>;
  units: readonly QueueUnit[];
}): (item: PathItem) => number {
  const unitRounds = listUnitRounds({ situations, units });
  const courseRounds = new Map(lessons.map((row) => [row.lessonId, row.courseOrder?.round]));
  const chapterRounds = new Map(units.map((unit) => [unit.chapterId, unit.round]));

  return (item) =>
    unitRounds.get(item.key) ??
    courseRounds.get(item.lessonId ?? "") ??
    topicRounds.get(item.skillId ?? "") ??
    (item.chapterId ? chapterRounds.get(item.chapterId) : undefined) ??
    0;
}
