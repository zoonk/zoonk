import { type Reads } from "../../access/open-door";

/** Whoever joined again has a row for each time, and what one of them proves counts for the row they have now. */
export async function findEveryRow(
  { query: { teamsPeople } }: Reads<"teamsPeople">,
  personIds: readonly string[],
): Promise<string[]> {
  const people = await teamsPeople.findMany({
    columns: { userId: true },
    where: { id: { in: [...personIds] } },
  });

  const rows = await teamsPeople.findMany({
    columns: { id: true },
    where: { userId: { in: people.flatMap(({ userId }) => userId ?? []) } },
  });

  return [...new Set([...personIds, ...rows.map(({ id }) => id)])];
}
