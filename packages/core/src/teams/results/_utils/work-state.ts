import { z } from "zod";
import { type Coverage } from "../../required/_utils/coverage";

/** All a page says of how somebody is doing, in the order it says it. */
const WORK_STATES = ["done", "started", "notYet"] as const;

export const workStateSchema = z.enum(WORK_STATES);

export type WorkState = z.output<typeof workStateSchema>;

type Round = { doneOn: Date | null; startedOn: Date | null };

export function toState(rounds: readonly Round[]): WorkState {
  const open = rounds.find(({ doneOn }) => !doneOn);

  if (!open) {
    return "done";
  }

  return open.startedOn ? "started" : "notYet";
}

/** Everybody a course counts: a record that's still good is done, wherever they took it, and whoever is excused isn't in it. */
export function getCourseStates({
  covered,
  missing,
}: Pick<Coverage, "covered" | "missing">): ReadonlyMap<string, WorkState> {
  return new Map<string, WorkState>([
    ...covered.flatMap(({ id, isCounted }) => (isCounted ? [[id, "done"] as const] : [])),
    ...missing.flatMap(({ excused, hasStarted, id }) =>
      excused ? [] : [[id, hasStarted ? "started" : "notYet"] as const],
    ),
  ]);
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
