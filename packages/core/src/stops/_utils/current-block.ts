import { type PathItem, isCloser } from "../../plans/path/path-item";
import {
  type PathBlock,
  type PathStageRows,
  findNextItem,
  listPathStages,
} from "../../plans/path/path-stages";
import { type LongTask } from "../../sessions/block-identity";
import { getDueLongTask } from "./due-long-task";
import { type ActiveBlock, type PathFacts, countStudied } from "./path-facts";

export type BlockPlace = { block: PathBlock<PathItem>; stage: PathStageRows<PathItem> };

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
  | { kind: "preparing"; next: PathItem; stage: PathStageRows<PathItem> };

export function listBlockItems({ closer, lessons }: PathBlock<PathItem>): PathItem[] {
  return closer ? [...lessons, closer] : [...lessons];
}

export function findBlockPlace(items: readonly PathItem[], key: string): BlockPlace | null {
  return (
    listPathStages(items)
      .flatMap((stage) => stage.blocks.map((block) => ({ block, stage })))
      .find(({ block }) => listBlockItems(block).some((item) => item.key === key)) ?? null
  );
}

function isBlockUntouched({ block, facts }: { block: PathBlock<PathItem>; facts: PathFacts }) {
  const started = new Set(facts.active.flatMap(({ payload }) => payload.planItemId ?? []));

  return (
    block.lessons.some((item) => item.status === "todo") &&
    listBlockItems(block).every(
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
    !isBlockUntouched({ block: place.block, facts })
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
    : { kind: "preparing", next, stage: place.stage };
}

export function findFollowingBlock({
  block,
  items,
}: {
  block: PathBlock<PathItem>;
  items: readonly PathItem[];
}): PathBlock<PathItem> | null {
  const blocks = listPathStages(items).flatMap((stage) => stage.blocks);
  const first = listBlockItems(block)[0]?.key;
  const index = blocks.findIndex((other) => listBlockItems(other)[0]?.key === first);

  const following = blocks
    .slice(index + 1)
    .find((other) => listBlockItems(other).some((item) => item.status === "todo"));

  // Lessons past a fight still to come aren't what's next.
  return following?.lessons.some((item) => item.status === "todo") ? following : null;
}
