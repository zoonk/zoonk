import { type TeamsPerson } from "@zoonk/db";
import { type TeamsReads } from "../../access/door-table";

type Door = { teamsPerson: Pick<TeamsReads<"TeamsPerson">, "findMany"> };

type Listed = Pick<TeamsPerson, "id" | "userId">;

/**
 * Whoever was taken out and joined again has a row for each time. By the id of each earlier one, the id of the row
 * they have now. Only an account says two rows are one person.
 */
export async function findEarlierRows(
  { teamsPerson }: Door,
  people: readonly Listed[],
): Promise<ReadonlyMap<string, string>> {
  const nowOf = new Map(
    people.flatMap(({ id, userId }) => (userId ? [[userId, id] as const] : [])),
  );

  if (nowOf.size === 0) {
    return new Map();
  }

  const earlier = await teamsPerson.findMany({
    select: { id: true, userId: true },
    where: { leftOn: { not: null }, userId: { in: [...nowOf.keys()] } },
  });

  return new Map(
    earlier.flatMap(({ id, userId }) => {
      const now = nowOf.get(userId ?? "");
      return now && now !== id ? [[id, now] as const] : [];
    }),
  );
}

/** Every row of whoever this one is of, itself included. */
export async function findEveryRow({ teamsPerson }: Door, personId: string): Promise<string[]> {
  const [person] = await teamsPerson.findMany({
    select: { userId: true },
    where: { id: personId },
  });

  const rows = person?.userId
    ? await teamsPerson.findMany({ select: { id: true }, where: { userId: person.userId } })
    : [];

  return [...new Set([personId, ...rows.map(({ id }) => id)])];
}
