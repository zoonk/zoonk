import { type PathItem } from "../../plans/path/path-item";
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

export type PathStop = BlockPlace & { active: ActiveBlock | null; item: PathItem };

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

export function findActiveBlock({
  active,
  item,
}: Pick<PathFacts, "active"> & Pick<PathStop, "item">): ActiveBlock | null {
  return active.find((block) => item.id !== null && block.payload.planItemId === item.id) ?? null;
}

function findPathStop({
  facts,
  stopKey,
}: {
  facts: PathFacts;
  stopKey: string;
}): (PathStop & { kind: "path" }) | null {
  const item = facts.items.find(({ key }) => key === stopKey);
  const place = item && findBlockPlace(facts.items, item.key);

  return item && place
    ? { ...place, active: findActiveBlock({ active: facts.active, item }), item, kind: "path" }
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
