import { type ExistingPlanItem } from "./plan-items";
import { type PlannerLesson, type QueueUnit, getLessonKey } from "./plan-units";

type ProgressItem = Pick<
  ExistingPlanItem,
  "chapterId" | "completedAt" | "kind" | "lessonId" | "skillId" | "status"
>;

/** The goal's open set: its stops' keys and when it opened. */
export type OpenSetStart = { keys: ReadonlySet<string>; openedAt: Date };

function isInOpenSet(item: ProgressItem, openSet: OpenSetStart | null): boolean {
  return item.lessonId !== null && (openSet?.keys.has(getLessonKey(item.lessonId)) ?? false);
}

/** A chapter's lessons left to study, its open set's counted whether finished or not. */
function listLeft({
  chapterId,
  items,
  openSet,
}: {
  chapterId: string;
  items: readonly ProgressItem[];
  openSet: OpenSetStart | null;
}): ProgressItem[] {
  return items.filter(
    (item) =>
      item.kind === "lesson" &&
      item.chapterId === chapterId &&
      (item.status === "todo" || isInOpenSet(item, openSet)),
  );
}

/**
 * The chapter the learner began last, while it has lessons left. Opening a set begins its chapter,
 * so finishing one of the set's lessons never moves what comes after it; a lesson finished outside
 * the set after it opened begins that lesson's chapter.
 */
export function findChapterInProgress(
  items: readonly ProgressItem[],
  openSet: OpenSetStart | null = null,
): string | null {
  const hasLeft = (chapterId: string | null): chapterId is string =>
    chapterId !== null && listLeft({ chapterId, items, openSet }).length > 0;

  const lessons = items.filter((item) => item.kind === "lesson");

  const last = lessons
    .filter((item) => item.status === "done" && item.completedAt && !isInOpenSet(item, openSet))
    .toSorted((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0))
    .at(0);

  const opened = lessons.find((item) => isInOpenSet(item, openSet))?.chapterId ?? null;
  const finished = last?.chapterId ?? null;
  const finishedLater = (last?.completedAt?.getTime() ?? 0) > (openSet?.openedAt.getTime() ?? 0);

  if (hasLeft(finished) && (finishedLater || !hasLeft(opened))) {
    return finished;
  }

  return hasLeft(opened) ? opened : null;
}

function findSeen({
  todo,
  unit,
}: {
  todo: readonly ProgressItem[];
  unit: QueueUnit;
}): ProgressItem | undefined {
  return todo.find((item) =>
    item.lessonId ? item.lessonId === unit.lessonId : item.skillId === unit.skillId,
  );
}

function markSeen({
  chapterId,
  todo,
  units,
}: {
  chapterId: string;
  todo: readonly ProgressItem[];
  units: readonly QueueUnit[];
}): QueueUnit[] {
  return units.map((unit) => {
    if (unit.chapterId !== chapterId || !findSeen({ todo, unit })) {
      return unit;
    }

    return { ...unit, inProgress: true };
  });
}

function findStartIndex({ rest, started }: { rest: readonly QueueUnit[]; started: QueueUnit[] }) {
  const phase = Math.min(...started.map((unit) => unit.phase));
  const at = rest.findIndex((unit) => unit.phase >= phase);

  return at === -1 ? rest.length : at;
}

function listStudiedSkills({
  items,
  lessons,
}: {
  items: readonly ProgressItem[];
  lessons: readonly Pick<PlannerLesson, "lessonId" | "skillIds">[];
}): Set<string> {
  const taught = new Map(lessons.map((lesson) => [lesson.lessonId, lesson.skillIds]));

  return new Set(
    items.flatMap((item) =>
      item.kind === "lesson" && item.status === "done"
        ? [...(item.skillId ? [item.skillId] : []), ...(taught.get(item.lessonId ?? "") ?? [])]
        : [],
    ),
  );
}

function listWaiting({
  chapter,
  prerequisites,
  studied,
  units,
}: {
  chapter: readonly QueueUnit[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  studied: ReadonlySet<string>;
  units: readonly QueueUnit[];
}): Set<QueueUnit> {
  const waiting = new Set<QueueUnit>();

  const grow = (): Set<QueueUnit> => {
    const started = chapter.filter((unit) => !waiting.has(unit));
    const rest = units.filter((unit) => !started.includes(unit));
    const index = started.length > 0 ? findStartIndex({ rest, started }) : 0;
    const before = new Set(rest.slice(0, index).map((unit) => unit.skillId));
    const later = new Set(rest.slice(index).map((unit) => unit.skillId));

    const isLater = (skillId: string) =>
      later.has(skillId) && !before.has(skillId) && !studied.has(skillId);

    const blocked = started.filter((unit) =>
      (prerequisites.get(unit.skillId ?? "") ?? []).some((skillId) => isLater(skillId)),
    );

    blocked.forEach((unit) => waiting.add(unit));
    return blocked.length > 0 ? grow() : waiting;
  };

  return grow();
}

/** Marks the chapter in progress's lessons, in place. */
export function markChapterInProgress({
  items,
  openSet = null,
  units,
}: {
  items: readonly ProgressItem[];
  openSet?: OpenSetStart | null;
  units: readonly QueueUnit[];
}): QueueUnit[] {
  const chapterId = findChapterInProgress(items, openSet);

  if (!chapterId) {
    return [...units];
  }

  const todo = listLeft({ chapterId, items, openSet });

  return markSeen({ chapterId, todo, units });
}

export function putChapterInProgressFirst({
  items,
  lessons = [],
  openSet = null,
  prerequisites = new Map(),
  units,
}: {
  items: readonly ProgressItem[];
  lessons?: readonly Pick<PlannerLesson, "lessonId" | "skillIds">[];
  openSet?: OpenSetStart | null;
  prerequisites?: ReadonlyMap<string, readonly string[]>;
  units: readonly QueueUnit[];
}): QueueUnit[] {
  const chapterId = findChapterInProgress(items, openSet);

  if (!chapterId) {
    return [...units];
  }

  const marked = markChapterInProgress({ items, openSet, units });

  const chapter = marked.filter((unit) => unit.chapterId === chapterId);
  const studied = listStudiedSkills({ items, lessons });
  const waiting = listWaiting({ chapter, prerequisites, studied, units: marked });
  const started = chapter.filter((unit) => !waiting.has(unit));

  if (started.length === 0) {
    return marked;
  }

  const rest = marked.filter((unit) => !started.includes(unit));
  const index = findStartIndex({ rest, started });

  return [...rest.slice(0, index), ...started, ...rest.slice(index)];
}
