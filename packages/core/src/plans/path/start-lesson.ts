import { type QueueUnit } from "./plan-units";
import { listBuiltOnSkills } from "./skill-order";

/**
 * The goal's first lesson opens its plan, whatever the plan's own order: the learner may have it on
 * screen, or be playing it, while the plan is laid out. Only its place moves, so the plan covers the
 * same lessons.
 */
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

/**
 * A lesson worth opening on moves to the front when nothing comes before it: it never jumps an
 * earlier phase, its own skill's earlier lessons or a skill its skill builds on.
 */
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
