import { type seePerson } from "@zoonk/core/teams/results/see-person";
import { type z } from "zod";

export type SeenPerson = z.output<typeof seePerson.output>;
export type Work = SeenPerson["works"][number];

/** What's done is done, a first month is changed in it, and what everybody has is for whoever runs the company. */
export function canChange({ by, doneOn }: Work, runs: boolean): boolean {
  return !doneOn && by !== "firstMonth" && (runs || by !== "everyone");
}

/** By their day, and whatever has none after those. */
export function listToDo(works: readonly Work[]): Work[] {
  return works
    .filter(({ doneOn }) => !doneOn)
    .toSorted((a, b) => Number(a.dueOn ?? Infinity) - Number(b.dueOn ?? Infinity));
}

export function listDone(works: readonly Work[]): Work[] {
  return works
    .filter(({ doneOn }) => doneOn)
    .toSorted((a, b) => Number(b.doneOn) - Number(a.doneOn));
}
