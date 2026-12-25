import { type Filter, type TransactionClient, tables } from "@zoonk/db";
import { type Groups, openDoor, toCondition } from "./open-door";

/** Numbers alone, so every door has them, whoever its records are cut to. */
export type CountsTeam = {
  /** Whoever came by each link and is still there, waiting for a yes or not. A link nobody came by isn't in it. */
  countByLink: () => Promise<ReadonlyMap<string, number>>;
  countTeam: () => Promise<number>;
};

const WORKS_THERE = {
  approvedAt: { isNotNull: true },
  leftOn: { isNull: true },
} satisfies Filter<"teamsPeople">;

export function openTeamCount(tx: TransactionClient, organizationId: string): CountsTeam {
  const whose = { organizationId };
  const people = openDoor(tx, { teamsPeople: { filled: whose, filter: whose } });
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The door's own, with the columns its type names.
  const { $groups } = people as unknown as Groups<"teamsPeople">;

  return {
    countByLink: async () => {
      const groups = await $groups(
        tables.teamsPeople,
        { by: ["linkId"] },
        toCondition("teamsPeople", { leftOn: { isNull: true }, linkId: { isNotNull: true } }),
      );

      return new Map(
        groups.flatMap(({ count, linkId }) => (linkId ? [[linkId, count] as const] : [])),
      );
    },
    countTeam: () => people.$count(tables.teamsPeople, toCondition("teamsPeople", WORKS_THERE)),
  };
}
