import { type PlannerLesson, type QueueUnit } from "./plan-units";

export function keepCourseLevels({
  lessons,
  units,
}: {
  lessons: readonly PlannerLesson[];
  units: QueueUnit[];
}): QueueUnit[] {
  return lessons.some((lesson) => lesson.courseOrder)
    ? units.toSorted((a, b) => a.round - b.round)
    : units;
}

export function followCourseLessonOrder({
  lessons,
  units,
}: {
  lessons: readonly PlannerLesson[];
  units: QueueUnit[];
}): QueueUnit[] {
  const order = new Map(lessons.map((lesson) => [lesson.lessonId, lesson.courseOrder]));

  if (!units.some((unit) => unit.lessonId && order.get(unit.lessonId))) {
    return units;
  }

  const firstRemainingInRound = new Map<number, number>();

  const positioned = units.toReversed().map((unit, index) => {
    const placement = unit.lessonId ? order.get(unit.lessonId) : undefined;
    const position = placement?.position ?? firstRemainingInRound.get(unit.round) ?? Infinity;

    if (placement) {
      firstRemainingInRound.set(
        unit.round,
        Math.min(position, firstRemainingInRound.get(unit.round) ?? Infinity),
      );
    }

    return { before: !placement, index: units.length - index, position, unit };
  });

  return positioned
    .toSorted(
      (a, b) =>
        a.unit.round - b.unit.round ||
        a.position - b.position ||
        Number(b.before) - Number(a.before) ||
        a.index - b.index,
    )
    .map((entry) => entry.unit);
}
