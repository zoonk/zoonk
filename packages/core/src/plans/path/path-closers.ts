import { type ChapterLesson, type ChapterOrder } from "./chapter-turns";
import { countLessons, runsOf } from "./cut-visits";
import { type CutStage, type PathSection } from "./keep-stages";
import { type Closer } from "./opening-chapters";
import { isAllSkipped } from "./path-stages";
import { type SavedGroup, isKnownStage, isReached } from "./saved-groups";
import { findCallUnit, repeatsCall } from "./unit-calls";

/** How many stages a fight or a call comes after. */
const STAGES_PER_CLOSER = 3;

/** An exam opens each topic with a short stage, and three of those are too little to fight about. */
const LESSONS_PER_EXAM_FIGHT = 8;

export function getCloserKind(order: ChapterOrder): Closer["kind"] | null {
  switch (order.kind) {
    case "exam":
    case "mixed":
      return "boss";
    case "language":
      return "checkpoint";
    case "learn":
      return order.plays ? "practice" : "boss";
    case "explain":
      return null;
    default:
      return order satisfies never;
  }
}

/**
 * A closer is to do while a lesson it covers is, and never asked for when a test found them all
 * known. A practice first placed behind lessons already over is never sent back to. A fight is the
 * stage's proof, so only a test passes it: behind studied lessons it's to do.
 */
function closerStatus({
  kind,
  lessons,
  saved,
}: {
  kind: Closer["kind"];
  lessons: readonly ChapterLesson[];
  saved?: Closer;
}): Closer["status"] {
  if (saved && (saved.started || saved.status === "done" || saved.status === "skipped")) {
    return saved.status;
  }

  if (lessons.some((lesson) => lesson.status === "todo")) {
    return "todo";
  }

  if (!lessons.some((lesson) => lesson.status === "done")) {
    return "testedOut";
  }

  return kind === "boss" ? "todo" : (saved?.status ?? "testedOut");
}

export type CutCloser = Closer & {
  /** The unit a call is about; null for a fight or a set to play. */
  chapterId: string | null;
  /** The key it was saved under, which changes with the stage it follows. */
  savedKey?: string;
};

/** Null where the learner skipped what it would ask about and never started it. */
export function closerFor({
  covered,
  kind,
  saved,
  stage,
}: {
  covered: readonly ChapterLesson[];
  kind: Closer["kind"];
  saved: Closer | null;
  stage: { id: number; items: readonly ChapterLesson[] };
}): CutCloser | null {
  const [first] = stage.items;
  const keep = saved && (saved.started || saved.status !== "todo");

  if (!first || (isAllSkipped(covered) && !keep)) {
    return null;
  }

  const firstLessonKey = keep ? saved.firstLessonKey : first.key;

  return {
    chapterId: kind === "checkpoint" ? findCallUnit(covered) : null,
    firstLessonKey,
    key: kind === "boss" ? `boss:${stage.id}` : `${kind}:${firstLessonKey}`,
    kind,
    ...(saved && { savedKey: saved.key }),
    status: closerStatus({ kind, lessons: covered, saved: saved ?? undefined }),
  };
}

/** Stages in path order, with what closes them after the last one. */
export type CutGroup<Item> = {
  saved: SavedGroup["closer"];
  stages: CutStage<Item>[];
  closes: boolean;
};

function listLessons<Item>(groups: readonly Pick<CutGroup<Item>, "stages">[]): Item[] {
  return groups.flatMap(({ stages }) => stages.flatMap(({ items }) => items));
}

/** Whether something closes `open`, the stages after `groups`. */
function canClose<Item extends ChapterLesson>({
  groups,
  kind,
  open,
}: {
  groups: readonly CutGroup<Item>[];
  kind: Closer["kind"];
  open: CutStage<Item>[];
}): boolean {
  if (isAllSkipped(listLessons([{ stages: open }]))) {
    return false;
  }

  const last = groups.findLastIndex(({ closes }) => closes);

  return (
    kind !== "checkpoint" ||
    !repeatsCall({
      before: listLessons(groups.slice(Math.max(last, 0), last + 1)),
      lessons: listLessons([...groups.slice(last + 1), { stages: open }]),
    })
  );
}

function isFull<Item extends ChapterLesson>({
  isExam,
  stages,
}: {
  isExam: boolean;
  stages: readonly CutStage<Item>[];
}): boolean {
  if (!isExam) {
    return stages.length >= STAGES_PER_CLOSER;
  }

  // Skipping a topic they know never brings a fight on.
  const own = stages.filter((stage) => !isKnownStage(stage));
  const lessons = countLessons(own.flatMap(({ items }) => items));

  return own.length >= STAGES_PER_CLOSER && lessons >= LESSONS_PER_EXAM_FIGHT;
}

/**
 * A closer comes after every third stage, once an exam's hold enough lessons, and at the end, where
 * a lone last stage joins the group before it. A call that would repeat waits for the first stage of
 * another unit.
 */
function groupStages<Item extends ChapterLesson>({
  before,
  isExam,
  kind,
  stages,
}: {
  before: readonly CutGroup<Item>[];
  isExam: boolean;
  kind: Closer["kind"];
  stages: CutStage<Item>[];
}): CutGroup<Item>[] {
  const groups: CutGroup<Item>[] = [];
  const open: CutStage<Item>[] = [];

  const isClosed = () => canClose({ groups: [...before, ...groups], kind, open });

  for (const stage of stages) {
    open.push(stage);

    if (isFull({ isExam, stages: open }) && isClosed()) {
      groups.push({ closes: true, saved: null, stages: open.splice(0) });
    }
  }

  const closes = isClosed();
  const last = groups.at(-1);

  if (last && (open.length === 1 || !closes)) {
    last.stages.push(...open);
  } else if (open.length > 0) {
    groups.push({ closes, saved: null, stages: open });
  }

  return groups;
}

export function listGroups<Item extends ChapterLesson>({
  isExam,
  kind,
  oneFight,
  savedGroups,
  sections,
}: {
  isExam: boolean;
  kind: Closer["kind"];
  oneFight: boolean;
  savedGroups: readonly SavedGroup[];
  sections: PathSection<Item>[];
}): CutGroup<Item>[] {
  const stages = sections.flatMap((section) => section.stages);

  if (oneFight && stages.length > 0) {
    const saved = savedGroups.findLast((group) => group.closer)?.closer ?? null;
    return [{ closes: true, saved, stages }];
  }

  const groups: CutGroup<Item>[] = [];
  const open: CutStage<Item>[] = [];

  for (const [index, { group, stages: own }] of sections.entries()) {
    const next = sections[index + 1];

    if (kind === "practice") {
      const last = own.at(-1);

      groups.push(
        ...own.map((stage) => ({
          closes: true,
          saved: stage === last ? (group?.closer ?? null) : null,
          stages: [stage],
        })),
      );
    } else if (
      group &&
      !group.closer &&
      (isExam || own.length < STAGES_PER_CLOSER) &&
      next &&
      next.group === null
    ) {
      // The next stages join a group that lost what closed it: its own were moved or ordered again.
      open.push(...own);
    } else if (group) {
      const isKept = group.closer !== null && isReached(group.closer);
      const closes = isKept || canClose({ groups, kind, open: own });
      groups.push({ closes, saved: group.closer, stages: own });
    } else {
      for (const level of runsOf(
        [...open.splice(0), ...own],
        ({ items: [first] }) => first?.courseLevel,
      )) {
        groups.push(...groupStages({ before: groups, isExam, kind, stages: level }));
      }
    }
  }

  return groups;
}
