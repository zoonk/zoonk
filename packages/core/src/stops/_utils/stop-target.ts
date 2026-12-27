import { type PathCloser } from "../../plans/path-stage-contract";
import { type CloserKind, type PathItem, getUnitPracticeKey } from "../../plans/path/path-item";
import { getCloserKind } from "../../plans/path/path-stages";
import { toIsoDate } from "../../plans/path/plan-date";
import { readReviewKeyDate } from "../goal-next-contract";
import {
  type BlockPlace,
  type CurrentLongTask,
  findBlockPlace,
  findCurrentBlock,
} from "./current-block";
import { type TurnState, readDatedMockKey } from "./dated-mocks";
import { readMistakesKeyStage } from "./mistakes-key";
import { type ActiveBlock, type PathFacts } from "./path-facts";
import { type ReturningLesson, findReturningBlock, readReturningKey } from "./returning-lesson";

export type PathStop = BlockPlace & {
  active: ActiveBlock | null;
  item: PathItem;
  /** Whether a unit's closer opens its call or the practice in its place; null for other stops. */
  unitMode: "call" | "practice" | null;
};

export type StopTarget =
  | { kind: "review" }
  /** A stage's mistakes: the run under way for it, or the offer at its start, checked under the lock. */
  | { kind: "mistakes"; stage: number }
  /** A mock the learner dated, from its day until it's taken or skipped. */
  | { kind: "turn"; turn: TurnState }
  | (PathStop & { kind: "path" })
  | { kind: "longTask"; longTask: CurrentLongTask }
  | { active: ActiveBlock | null; kind: "returning"; returning: ReturningLesson }
  | { kind: "changed" };

function isUnitPractice({ payload }: Pick<ActiveBlock, "payload">): boolean {
  return payload.checkpoint === null;
}

export function findActiveBlock({
  active,
  item,
  unitMode,
}: Pick<PathFacts, "active"> & Pick<PathStop, "item" | "unitMode">): ActiveBlock | null {
  return (
    active.find(
      (block) =>
        item.id !== null &&
        block.payload.planItemId === item.id &&
        (unitMode === null || isUnitPractice(block) === (unitMode === "practice")),
    ) ?? null
  );
}

/** How a unit's closer plays: as the block under way does, else by whether the learner has calls. */
function getUnitMode({
  active,
  calls,
  item,
}: Pick<PathFacts, "active" | "calls"> & { item: PathItem }): PathStop["unitMode"] {
  if (item.kind !== "checkpoint") {
    return null;
  }

  const started = active.find(
    (block) => item.id !== null && block.payload.planItemId === item.id && block.startedAt !== null,
  );

  if (started) {
    return isUnitPractice(started) ? "practice" : "call";
  }

  return calls ? "call" : "practice";
}

export function getCloserPlay({
  active,
  calls,
  item,
}: Pick<PathFacts, "active" | "calls"> & { item: PathItem & { kind: CloserKind } }): {
  kind: PathCloser["kind"];
  unitMode: PathStop["unitMode"];
} {
  const unitMode = getUnitMode({ active, calls, item });
  return { kind: unitMode ?? getCloserKind({ calls, kind: item.kind }), unitMode };
}

function matchStop({ item, stopKey }: { item: PathItem; stopKey: string }) {
  if (item.kind !== "checkpoint") {
    return item.key === stopKey ? { unitMode: null } : null;
  }

  if (item.key === stopKey) {
    return { unitMode: "call" as const };
  }

  return getUnitPracticeKey(item.facts?.firstLessonKey ?? "") === stopKey
    ? { unitMode: "practice" as const }
    : null;
}

function findPathStop({
  facts,
  stopKey,
}: {
  facts: PathFacts;
  stopKey: string;
}): (PathStop & { kind: "path" }) | null {
  const [found] = facts.items.flatMap((item) => {
    const match = matchStop({ item, stopKey });
    return match ? [{ ...match, item }] : [];
  });

  const place = found && findBlockPlace(facts.items, found.item.key);

  return found && place
    ? {
        ...place,
        ...found,
        active: findActiveBlock({ active: facts.active, ...found }),
        kind: "path",
      }
    : null;
}

/**
 * Finds what a request names among what the goal holds now. Any stop that isn't over can start: one
 * further down the path, and one that was skipped or lost. One that's over, a topic with no lesson
 * yet, or another day's review is `changed`.
 */
export function findStopTarget({
  facts,
  stopKey,
}: {
  facts: PathFacts;
  stopKey: string;
}): StopTarget {
  const reviewDate = readReviewKeyDate(stopKey);

  if (reviewDate) {
    return reviewDate === toIsoDate(facts.today) ? { kind: "review" } : { kind: "changed" };
  }

  const mistakesStage = readMistakesKeyStage(stopKey);

  if (mistakesStage !== null) {
    return { kind: "mistakes", stage: mistakesStage };
  }

  const turnId = readDatedMockKey(stopKey);

  if (turnId) {
    const turn = facts.turns.find((candidate) => candidate.id === turnId);

    return turn && (turn.status === "due" || turn.status === "active")
      ? { kind: "turn", turn }
      : { kind: "changed" };
  }

  const returning = readReturningKey(stopKey);

  if (returning) {
    return { active: findReturningBlock({ facts, returning }), kind: "returning", returning };
  }

  const current = findCurrentBlock(facts);

  if (current.kind === "longTask" && current.longTask.key === stopKey) {
    return { kind: "longTask", longTask: current.longTask };
  }

  const stop = findPathStop({ facts, stopKey });

  return stop &&
    (stop.item.status === "todo" || stop.item.status === "skipped") &&
    (stop.item.kind !== "lesson" || stop.item.lessonId)
    ? stop
    : { kind: "changed" };
}
