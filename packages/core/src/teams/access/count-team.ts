import { type TransactionClient } from "@zoonk/db";

/** How many work at a company today, as a number alone: every door has it, whoever its records are cut to. */
export type CountsTeam = { countTeam: () => Promise<number> };

export function openTeamCount(tx: TransactionClient, organizationId: string): CountsTeam {
  return {
    countTeam: () =>
      tx.teamsPerson.count({ where: { approvedAt: { not: null }, leftOn: null, organizationId } }),
  };
}
