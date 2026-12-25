import { type Filter, type TransactionClient, tables } from "@zoonk/db";
import { matching } from "./matching";
import { type Groups, openDoor } from "./open-door";

/** Numbers alone, so every door has them, whoever its records are cut to. */
export type CountsTeam = {
  /** Whoever came by each link and is still there, waiting for a yes or not. A link nobody came by isn't in it. */
  countByLink: () => Promise<ReadonlyMap<string, number>>;
  countTeam: () => Promise<number>;
  /** Who has a place there today: what a plan is paid for, and what one person alone has for free. */
  countThere: () => Promise<number>;
  /**
   * Whether all of them work there, for whoever is named on a course or a first month. `names` also has who left and
   * who still waits for a yes.
   */
  workThere: (ids: readonly string[]) => Promise<boolean>;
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

  const countWhere = (where: Filter<"teamsPeople">) =>
    people.$count(tables.teamsPeople, matching.teamsPeople(where));

  return {
    countByLink: async () => {
      const groups = await $groups(
        tables.teamsPeople,
        { by: ["linkId"] },
        matching.teamsPeople({ leftOn: { isNull: true }, linkId: { isNotNull: true } }),
      );

      return new Map(
        groups.flatMap(({ count, linkId }) => (linkId ? [[linkId, count] as const] : [])),
      );
    },
    countTeam: () => countWhere(WORKS_THERE),
    countThere: () => countWhere({ leftOn: { isNull: true }, stays: { toDay: { isNull: true } } }),
    workThere: async (ids) => {
      const named = [...new Set(ids)];
      return (await countWhere({ ...WORKS_THERE, id: { in: named } })) === named.length;
    },
  };
}
