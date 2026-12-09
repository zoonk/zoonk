import { type GoalSetStop } from "@zoonk/db";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { readReviewKeyDate } from "../set-contract";
import { type PlannedStop, planNextSet } from "./planned-set";
import { type SetFacts } from "./set-facts";
import { type StopSet } from "./stop-blocks";

type TargetStop = PlannedStop & {
  /** Its saved row once its set is open. */
  saved: Pick<GoalSetStop, "blockId" | "id" | "status"> | null;
};

/** What a start or a skip names: the day's Review, or a stop of the goal's current set. */
export type StopTarget =
  | { kind: "review" }
  | { kind: "stop"; set: StopSet; stop: TargetStop }
  /** The set or stop the screen showed is gone, or the stop is already over. */
  | { kind: "changed" };

function getCurrentSet(facts: SetFacts): (Omit<StopSet, "stops"> & { stops: TargetStop[] }) | null {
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
    prerequisites: facts.prerequisites,
    sets: facts.sets,
  });

  return plan.status === "set"
    ? { ...plan.set, id: null, stops: plan.set.stops.map((stop) => ({ ...stop, saved: null })) }
    : null;
}

/**
 * Finds what the request names among what the goal holds now. A set the screen read before it
 * opened (`setId` null) still matches once another request has opened it, since a stop's key stays
 * the same; any other set, a stop that's over, or another day's Review is `changed`.
 */
export function findStopTarget({
  facts,
  setId,
  stopKey,
}: {
  facts: SetFacts;
  setId: string | null;
  stopKey: string;
}): StopTarget {
  const reviewDate = readReviewKeyDate(stopKey);

  if (reviewDate) {
    return reviewDate === toIsoDate(facts.today) ? { kind: "review" } : { kind: "changed" };
  }

  const set = getCurrentSet(facts);
  const stop = set?.stops.find((candidate) => candidate.key === stopKey);

  if (!set || !stop || (setId !== null && setId !== set.id)) {
    return { kind: "changed" };
  }

  return (stop.saved?.status ?? "todo") === "todo"
    ? { kind: "stop", set, stop }
    : { kind: "changed" };
}
