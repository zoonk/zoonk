import { type Filter, type TransactionClient, tables } from "@zoonk/db";
import { openDoor, toCondition } from "./open-door";

/** A number alone, so every door has it, whoever its records are cut to. */
export type CountsTeam = { countTeam: () => Promise<number> };

const WORKS_THERE = {
  approvedAt: { isNotNull: true },
  leftOn: { isNull: true },
} satisfies Filter<"teamsPeople">;

export function openTeamCount(tx: TransactionClient, organizationId: string): CountsTeam {
  const whose = { organizationId };
  const people = openDoor(tx, { teamsPeople: { filled: whose, filter: whose } });

  return {
    countTeam: () => people.$count(tables.teamsPeople, toCondition("teamsPeople", WORKS_THERE)),
  };
}
