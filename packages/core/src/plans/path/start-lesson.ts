import { type QueueUnit } from "./plan-units";
import { listBuiltOnSkills } from "./skill-order";

/** First whatever the plan's own order: the learner may be playing it while the plan is laid out. */
export function putOpeningFirst({
  lessonId,
  units,
}: {
  lessonId: string | null | undefined;
  units: readonly QueueUnit[];
}): QueueUnit[] {
  const [first] = units;
  const opening = units.find((unit) => unit.lessonId !== null && unit.lessonId === lessonId);

  return first && opening
    ? [{ ...opening, phase: first.phase }, ...units.filter((unit) => unit !== opening)]
    : [...units];
}

/** Never jumps an earlier phase, its skill's earlier lessons or a skill its skill builds on. */
export function putStartLessonFirst({
  lessonId,
  prerequisites,
  units,
}: {
  lessonId: string | null | undefined;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  units: readonly QueueUnit[];
}): QueueUnit[] {
  const index = units.findIndex((unit) => unit.lessonId !== null && unit.lessonId === lessonId);
  const start = units[index];

  if (!start || index === 0) {
    return [...units];
  }

  const ahead = units.slice(0, index);

  const builtOn = listBuiltOnSkills({
    prerequisites,
    skillIds: start.skillId ? [start.skillId] : [],
  });

  const waits = ahead.some(
    (unit) =>
      unit.phase < start.phase ||
      unit.skillId === start.skillId ||
      (unit.skillId !== null && builtOn.has(unit.skillId)),
  );

  if (waits) {
    return [...units];
  }

  return [start, ...ahead, ...units.slice(index + 1)];
}
