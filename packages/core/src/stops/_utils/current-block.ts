import { type PathItem, isCloser } from "../../plans/path/path-item";
import { findNextItem } from "../../plans/path/path-stages";
import {
  type Stage,
  type StageGroup,
  listNumberedStages,
  listStageGroups,
  listStageRows,
  listStages,
} from "../../plans/path/stages";
import { type LongTask } from "../../sessions/block-identity";
import { getDueLongTask } from "./due-long-task";
import { type ActiveBlock, type PathFacts, countStudied } from "./path-facts";

/** A stage with the group its closer covers. */
export type BlockPlace = { group: StageGroup<PathItem>; stage: Stage<PathItem> };

export type CurrentLongTask = {
  active: ActiveBlock | null;
  key: string;
  /** The exam day a moved mock keeps; undefined for a task on its own turn. */
  movedDay?: number | null;
  task: LongTask;
};

/** What a goal has to do now, worked out from its path and the long tasks it has had. */
export type CurrentBlock =
  | { kind: "finished" }
  | (BlockPlace & { kind: "longTask"; longTask: CurrentLongTask; next: PathItem })
  | (BlockPlace & { kind: "lessons"; next: PathItem })
  | (BlockPlace & { kind: "preparing"; next: PathItem });

/** A closer after a stage skipped whole is in the last stage before it that has a lesson to show. */
export function findBlockPlace(items: readonly PathItem[], key: string): BlockPlace | null {
  const places = listStageGroups(listStages(items)).flatMap((group) =>
    [...listNumberedStages(group.stages), ...group.stages].map((stage) => ({ group, stage })),
  );

  return places.find(({ stage }) => listStageRows(stage).some((item) => item.key === key)) ?? null;
}

function isStageUntouched({ facts, stage }: { facts: PathFacts; stage: Stage<PathItem> }) {
  const started = new Set(facts.active.flatMap(({ payload }) => payload.planItemId ?? []));

  return (
    stage.lessons.some((item) => item.status === "todo") &&
    listStageRows(stage).every(
      (item) => item.status !== "done" && !(item.id && started.has(item.id)),
    )
  );
}

function getLongTaskKey({ kind, lessons }: LongTask): string {
  return `${kind}:${lessons}`;
}

/** A moved mock waits for the stop it was put behind, and no longer once that stop left the path. */
function isMockWaiting({ items, settings }: PathFacts): boolean {
  const afterKey = settings.movedMock?.afterKey;
  return items.some((item) => item.key === afterKey && item.status === "todo");
}

function findLongTask({
  facts,
  place,
}: {
  facts: PathFacts;
  place: BlockPlace;
}): CurrentLongTask | null {
  const active = facts.active.find(({ payload }) => payload.longTask);

  if (active?.payload.longTask) {
    const task = active.payload.longTask;
    return { active, key: getLongTaskKey(task), task };
  }

  if (
    !facts.longTask ||
    facts.longTask.heldForTurn ||
    isMockWaiting(facts) ||
    !isStageUntouched({ facts, stage: place.stage })
  ) {
    return null;
  }

  const studied = countStudied(facts.items);
  const kind = getDueLongTask({ ...facts.longTask, studied });

  if (!kind) {
    return null;
  }

  const task = { kind, lessons: studied };
  const movedDay = kind === "mock" ? facts.settings.movedMock?.day : undefined;

  return { active: null, key: getLongTaskKey(task), movedDay, task };
}

export function findCurrentBlock(facts: PathFacts): CurrentBlock {
  const next = findNextItem(facts.items);
  const place = next && findBlockPlace(facts.items, next.key);

  if (!next || !place) {
    return { kind: "finished" };
  }

  const longTask = findLongTask({ facts, place });

  if (longTask) {
    return { ...place, kind: "longTask", longTask, next };
  }

  return next.lessonId || isCloser(next)
    ? { ...place, kind: "lessons", next }
    : { ...place, kind: "preparing", next };
}

/** The next stage with a lesson to do, unless a fight or a call still to come is first. */
export function findFollowingStage({
  items,
  stage,
}: {
  items: readonly PathItem[];
  stage: Stage<PathItem>;
}): Stage<PathItem> | null {
  const stages = listStages(items);
  const index = stages.findIndex(({ lessons }) => lessons[0]?.key === stage.lessons[0]?.key);

  const following = stages
    .slice(index + 1)
    .find((other) => listStageRows(other).some((item) => item.status === "todo"));

  return following?.lessons.some((item) => item.status === "todo") ? following : null;
}
