import { isWorkFinished } from "../_utils/work-progress";
import { type PathItem } from "./path-item";
import { type PlannerLesson, type QueueUnit } from "./plan-units";
import { listBuiltOnSkills } from "./skill-order";

/**
 * The lesson written for the learner leads until they skip it. In a situation, the first lesson
 * left there leads instead, until they begin that one.
 */
export function findStartLesson({
  finishedLessons = new Map(),
  isStarted,
  lessonId,
  lessons,
  saved,
  situations,
}: {
  finishedLessons?: ReadonlyMap<string, Date>;
  isStarted: (item: PathItem) => boolean;
  lessonId: string | null | undefined;
  /** In course order. */
  lessons: readonly Pick<PlannerLesson, "chapterId" | "lessonId">[];
  saved: readonly PathItem[];
  situations: ReadonlySet<string>;
}): string | null {
  const opening = lessons.find((lesson) => lesson.lessonId === lessonId);
  const item = saved.find((row) => row.lessonId !== null && row.lessonId === lessonId);

  if (!lessonId || item?.status === "skipped") {
    return null;
  }

  const isBegun = item && (isWorkFinished(item.status) || isStarted(item));

  if (isBegun || !opening?.chapterId || !situations.has(opening.chapterId)) {
    return lessonId;
  }

  const finished = new Set([
    ...finishedLessons.keys(),
    ...saved.flatMap((row) => (isWorkFinished(row.status) ? (row.lessonId ?? []) : [])),
  ]);

  const left = lessons.find(
    (lesson) => lesson.chapterId === opening.chapterId && !finished.has(lesson.lessonId),
  );

  return left?.lessonId ?? null;
}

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
    ? [{ ...opening, round: first.round }, ...units.filter((unit) => unit !== opening)]
    : [...units];
}

/** Never jumps an earlier round, its skill's earlier lessons or a skill its skill builds on. */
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
      unit.round < start.round ||
      unit.skillId === start.skillId ||
      (unit.skillId !== null && builtOn.has(unit.skillId)),
  );

  if (waits) {
    return [...units];
  }

  return [start, ...ahead, ...units.slice(index + 1)];
}
