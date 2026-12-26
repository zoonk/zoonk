import { type TeamsPerson, type TransactionClient } from "@zoonk/db";
import { type ColumnReads, openColumns } from "./column-reads";
import { openDoor } from "./open-door";

const READ = ["id", "leftOn", "userId"] as const;

/**
 * Whoever was taken out and joined again has a row for each time. By the id of each earlier one, the id of the row
 * they have now. Only an account says two rows are one person.
 *
 * It's ids alone, so what somebody finished before they left still counts: whoever leads them reaches those
 * certificates (`teamsProofs` in `reach.ts`) and nothing else of that time.
 */
export type FindsEarlier = {
  findEarlier: (
    people: readonly Pick<TeamsPerson, "id" | "userId">[],
  ) => Promise<ReadonlyMap<string, string>>;
};

export function openEarlierRows(tx: TransactionClient, organizationId: string): FindsEarlier {
  const { query } = openDoor(tx, { teamsPeople: { filled: {}, filter: { organizationId } } });

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `READ` are the columns its type names.
  const rows = openColumns(query.teamsPeople, { by: READ, shows: READ }) as ColumnReads<
    "teamsPeople",
    (typeof READ)[number]
  >;

  return {
    findEarlier: async (people) => {
      const nowOf = new Map(
        people.flatMap(({ id, userId }) => (userId ? [[userId, id] as const] : [])),
      );

      if (nowOf.size === 0) {
        return new Map();
      }

      const earlier = await rows.findMany({
        where: { leftOn: { isNotNull: true }, userId: { in: [...nowOf.keys()] } },
      });

      return new Map(
        earlier.flatMap(({ id, userId }) => {
          const now = nowOf.get(userId ?? "");
          return now && now !== id ? [[id, now] as const] : [];
        }),
      );
    },
  };
}
