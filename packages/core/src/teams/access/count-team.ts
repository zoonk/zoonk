import { type TransactionClient } from "@zoonk/db";
import { openTable } from "./door-table";

/** How many work at a company today, as a number alone: every door has it, whoever its records are cut to. */
export type CountsTeam = { countTeam: () => Promise<number> };

const WORKS_THERE = { approvedAt: { not: null }, leftOn: null };

export function openTeamCount(tx: TransactionClient, organizationId: string): CountsTeam {
  const whose = { organizationId };
  const people = openTable({ filled: whose, filter: whose, model: "TeamsPerson", tx });

  return { countTeam: async () => Number(await people.count({ where: WORKS_THERE })) };
}
