import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";

export type Phone = WaitingAbsence["phones"][number];

/**
 * Whom to call next: whoever nobody called yet, in the school's own order, and then whoever was called longest ago.
 * Never somebody who's on the phone about it now, since they can't pick up twice.
 */
export function findNextPhone({
  calls,
  phones,
}: Pick<WaitingAbsence, "calls" | "phones">): Phone | null {
  const free = phones.filter(({ adultId }) => calls.every((call) => call.adultId !== adultId));
  const [first] = free.toSorted((a, b) => (a.last?.at ?? "").localeCompare(b.last?.at ?? ""));
  return first ?? null;
}
