import { z } from "zod";

/** All a page says of how somebody is doing, in the order it says it. */
export const WORK_STATES = ["done", "started", "notYet"] as const;

export const workStateSchema = z.enum(WORK_STATES);

export type WorkState = z.output<typeof workStateSchema>;

type Round = { doneOn: Date | null; startedOn: Date | null };

/** Where somebody is in one thing, whatever gave it and however many years it came around: what's open says it. */
export function toState(rounds: readonly Round[]): WorkState {
  const open = rounds.find(({ doneOn }) => !doneOn);

  if (!open) {
    return "done";
  }

  return open.startedOn ? "started" : "notYet";
}

export type StateCounts = Record<WorkState, number>;

/** People, never works: a course given twice or every year counts each of them once. */
export function countStates(
  works: readonly (Round & { personId: string })[],
): StateCounts & { people: number } {
  const states = [...Map.groupBy(works, ({ personId }) => personId).values()].map((rounds) =>
    toState(rounds),
  );

  const count = (state: WorkState) => states.filter((item) => item === state).length;

  return {
    done: count("done"),
    notYet: count("notYet"),
    people: states.length,
    started: count("started"),
  };
}
