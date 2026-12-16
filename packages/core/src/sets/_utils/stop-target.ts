import { type GoalSetStop } from "@zoonk/db";
import { toIsoDate } from "../../plans/path/plan-date";
import { readReviewKeyDate } from "../set-contract";
import { type TurnState, getDatedMockKey, isDatedMockKey } from "./dated-mocks";
import { type PlannedStop, planNextSet } from "./planned-set";
import { type SetFacts } from "./set-facts";
import { getGoalSetId } from "./set-id";
import { type StopSet } from "./stop-blocks";

type TargetStop = PlannedStop & {
  /** Its saved row once its set is open. */
  saved: Pick<GoalSetStop, "blockId" | "id" | "status"> | null;
};

/** What a start or a skip names: the day's Review, a mock the learner dated, or a stop of the set. */
export type StopTarget =
  | { kind: "review" }
  | { kind: "turn"; turn: TurnState }
  | { kind: "stop"; set: StopSet; stop: TargetStop }
  /** The set or stop the screen showed is gone, or the stop is already over. */
  | { kind: "changed" };

function getCurrentSet({
  facts,
  goalId,
}: {
  facts: SetFacts;
  goalId: string;
}): (Omit<StopSet, "id" | "stops"> & { id: string; stops: TargetStop[] }) | null {
  const { openSet } = facts;

  if (openSet) {
    return {
      id: openSet.id,
      number: openSet.number,
      phase: openSet.phase,
      stops: openSet.stops.map((saved) => ({ ...saved, saved, title: saved.titleSnapshot })),
    };
  }

  const plan = planNextSet({
    items: facts.items,
    longTask: facts.longTask,
    phaseChallengesRequired: facts.phaseChallengesRequired,
    practice: facts.practice,
    prerequisites: facts.prerequisites,
    sets: facts.sets,
  });

  return plan.status === "set"
    ? {
        ...plan.set,
        id: getGoalSetId({ goalId, kind: plan.set.kind, number: plan.set.number }),
        stops: plan.set.stops.map((stop) => ({ ...stop, saved: null })),
      }
    : null;
}

/**
 * Finds what the request names among what the goal holds now. A set has its id before it opens, so
 * a screen read before it opened still names it once another request has opened it; any other set,
 * a stop that's over, or another day's Review is `changed`.
 */
export function findStopTarget({
  facts,
  goalId,
  setId,
  stopKey,
}: {
  facts: SetFacts;
  goalId: string;
  setId: string;
  stopKey: string;
}): StopTarget {
  const reviewDate = readReviewKeyDate(stopKey);

  if (isDatedMockKey(stopKey)) {
    const turn = facts.turns.find(
      (candidate) => candidate.id === setId && getDatedMockKey(candidate.id) === stopKey,
    );

    return turn && (turn.status === "due" || turn.status === "active")
      ? { kind: "turn", turn }
      : { kind: "changed" };
  }

  if (reviewDate) {
    return reviewDate === toIsoDate(facts.today) ? { kind: "review" } : { kind: "changed" };
  }

  const set = getCurrentSet({ facts, goalId });
  const stop = set?.stops.find((candidate) => candidate.key === stopKey);

  if (!set || !stop || setId !== set.id) {
    return { kind: "changed" };
  }

  return (stop.saved?.status ?? "todo") === "todo"
    ? { kind: "stop", set, stop }
    : { kind: "changed" };
}
