import { type PathItem } from "../../plans/path/path-item";
import { toIsoDate } from "../../plans/path/plan-date";
import { readMistakesKeyDate, readReviewKeyDate } from "../day-keys";
import {
  type BlockPlace,
  type CurrentLongTask,
  findBlockPlace,
  findCurrentBlock,
} from "./current-block";
import { type TurnState, readDatedMockKey } from "./dated-mocks";
import { type EasyRound, findEasyRound, findEasyRoundBlock } from "./easy-round";
import { type ActiveBlock, type PathFacts } from "./path-facts";
import { type ReturningLesson, findReturningBlock, readReturningKey } from "./returning-lesson";

export type PathStop = BlockPlace & { active: ActiveBlock | null; item: PathItem };

export type StopTarget =
  | { kind: "review" }
  /** The day's mistakes: the run under way, or the day's session, checked under the lock. */
  | { kind: "mistakes" }
  /** A mock the learner dated, from its day until it's taken or skipped. */
  | { kind: "turn"; turn: TurnState }
  | (PathStop & { kind: "path" })
  | { kind: "longTask"; longTask: CurrentLongTask }
  | { active: ActiveBlock | null; kind: "returning"; returning: ReturningLesson }
  /** What the learner asked for when their lessons felt too hard. */
  | { active: ActiveBlock | null; kind: "easyRound"; round: EasyRound }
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
 * yet, or another day's review or mistakes is `changed`.
 */
export function findStopTarget({
  facts,
  stopKey,
}: {
  facts: PathFacts;
  stopKey: string;
}): StopTarget {
  const today = toIsoDate(facts.today);
  const reviewDate = readReviewKeyDate(stopKey);

  if (reviewDate) {
    return { kind: reviewDate === today ? "review" : "changed" };
  }

  const mistakesDate = readMistakesKeyDate(stopKey);

  if (mistakesDate) {
    return { kind: mistakesDate === today ? "mistakes" : "changed" };
  }

  const turnId = readDatedMockKey(stopKey);

  if (turnId) {
    const turn = facts.turns.find((candidate) => candidate.id === turnId);

    return turn && (turn.status === "due" || turn.status === "active")
      ? { kind: "turn", turn }
      : { kind: "changed" };
  }

  const round = findEasyRound({ settings: facts.settings, stopKey });

  if (round) {
    return {
      active: findEasyRoundBlock({ active: facts.active, round }),
      kind: "easyRound",
      round,
    };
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
