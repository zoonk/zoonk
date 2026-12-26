import { type Filter } from "@zoonk/db";

/**
 * What a first month gave somebody is its first round. A law's course in it comes back later, and that round is given
 * like any other course: it's in no month.
 */
export const IN_A_MONTH = {
  assignment: { pathId: { isNotNull: true } },
  round: 1,
} satisfies Filter<"teamsWorks">;

export const IN_NO_MONTH: Filter<"teamsWorks"> = {
  OR: [{ assignment: { pathId: { isNull: true } } }, { round: { gt: 1 } }],
};

export function isInAMonth({
  assignment: { pathId },
  round,
}: {
  assignment: { pathId: string | null };
  round: number;
}): boolean {
  return pathId !== null && round === IN_A_MONTH.round;
}

/** A talk or something to do in a first month is that page's, and often somebody else's to tick. */
export function isOnMonthAlone(work: Parameters<typeof isInAMonth>[0] & { kind: string }): boolean {
  return isInAMonth(work) && (work.kind === "meeting" || work.kind === "task");
}
