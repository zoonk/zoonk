import { type ChapterLesson, type ChapterOrder } from "./chapter-turns";
import { runsOf } from "./cut-visits";
import { type CutStage, type PathSection } from "./keep-stages";
import { type Closer } from "./opening-chapters";
import { isAllSkipped } from "./path-stages";
import { type SavedGroup, isReached } from "./saved-groups";

/** How many stages a fight or a call comes after. */
const STAGES_PER_CLOSER = 3;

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

/**
 * A closer comes after every third stage and at the end, where a lone last stage joins the group
 * before it. A visit never closes twice when `once`: the closer waits for the first stage of
 * another one.
 */
function groupStages<Item extends ChapterLesson>({
  closedVisit,
  once,
  stages,
  visits,
}: {
  closedVisit: number | undefined;
  once: boolean;
  stages: CutStage<Item>[];
  visits: ReadonlyMap<CutStage<Item>, number>;
}): CutGroup<Item>[] {
  const groups: CutGroup<Item>[] = [];
  const open: CutStage<Item>[] = [];
  const closed = { visit: closedVisit };
  const canClose = (stage: CutStage<Item>) => !once || visits.get(stage) !== closed.visit;

  for (const stage of stages) {
    open.push(stage);

    if (open.length >= STAGES_PER_CLOSER && canClose(stage)) {
      groups.push({ closes: true, saved: null, stages: open.splice(0) });
      closed.visit = visits.get(stage);
    }
  }

  const last = open.at(-1);
  const before = groups.at(-1);

  if (last && before && (open.length === 1 || !canClose(last))) {
    before.stages.push(...open);
  } else if (last) {
    groups.push({ closes: canClose(last), saved: null, stages: open });
  }

  return groups;
}

export function listGroups<Item extends ChapterLesson>({
  kind,
  oneFight,
  savedGroups,
  sections,
}: {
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

  // A topic nobody outlined yet will be several units, so none of its stages is a visit to one.
  const visits = new Map(
    runsOf(stages, (stage) => stage.items[0]?.chapterId ?? stage).flatMap((visit, index) =>
      visit.map((stage) => [stage, index]),
    ),
  );

  const groups: CutGroup<Item>[] = [];
  const once = kind === "checkpoint";

  const findClosedVisit = () => {
    const last = groups.at(-1);
    const end = last?.closes ? last.stages.at(-1) : undefined;
    return end && visits.get(end);
  };

  for (const { group, stages: own } of sections) {
    const last = own.at(-1);

    if (kind === "practice") {
      groups.push(
        ...own.map((stage) => ({
          closes: true,
          saved: stage === last ? (group?.closer ?? null) : null,
          stages: [stage],
        })),
      );
    } else if (group) {
      const repeats = once && last !== undefined && visits.get(last) === findClosedVisit();
      const closes = !repeats || (group.closer !== null && isReached(group.closer));
      groups.push({ closes, saved: group.closer, stages: own });
    } else {
      for (const level of runsOf(own, ({ items: [first] }) => first?.courseLevel)) {
        groups.push(
          ...groupStages({ closedVisit: findClosedVisit(), once, stages: level, visits }),
        );
      }
    }
  }

  return groups;
}
