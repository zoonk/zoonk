import { type Filter } from "@zoonk/db";
import { type TeamsWhere } from "@zoonk/db/teams-models";

/**
 * What a first month gave somebody is its first round. A law's course in it comes back later, and that round is given
 * like any other course: it's in no month.
 */
export const IN_A_MONTH = {
  assignment: { pathId: { isNotNull: true } },
  round: 1,
} satisfies Filter<"teamsWorks">;

export const IN_NO_MONTH: TeamsWhere<"TeamsWork"> = {
  OR: [{ assignment: { pathId: null } }, { round: { gt: 1 } }],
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
