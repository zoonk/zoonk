import { type GoalKind } from "@zoonk/db";
import { type PathItem } from "./path-item";
import { type PlannerLesson, type QueueUnit } from "./plan-units";

/**
 * A language chapter two topics share is still one situation, studied whole in the earlier round.
 */
function joinChapterRounds(units: readonly QueueUnit[]): (readonly [string, number])[] {
  return [...Map.groupBy(units, (unit) => unit.chapterId ?? unit.key).values()].flatMap((own) => {
    const round = Math.min(...own.map((unit) => unit.round));
    return own.map((unit) => [unit.key, round] as const);
  });
}

/** The round each of the path's lessons is studied in. */
export function createRoundOf({
  goal,
  lessons,
  rounds,
  units,
}: {
  goal: { kind: GoalKind };
  lessons: readonly PlannerLesson[];
  rounds: ReadonlyMap<string, number>;
  units: readonly QueueUnit[];
}): (item: PathItem) => number {
  const unitRounds = new Map(
    goal.kind === "language"
      ? joinChapterRounds(units)
      : units.map((unit) => [unit.key, unit.round] as const),
  );

  const courseRounds = new Map(lessons.map((row) => [row.lessonId, row.courseOrder?.round]));
  const chapterRounds = new Map(units.map((unit) => [unit.chapterId, unit.round]));

  return (item) =>
    unitRounds.get(item.key) ??
    courseRounds.get(item.lessonId ?? "") ??
    rounds.get(item.skillId ?? "") ??
    (item.chapterId ? chapterRounds.get(item.chapterId) : undefined) ??
    0;
}
