import "server-only";
import { type Filter, asc, type tables } from "@zoonk/db";
import { type Reads } from "../../access/open-door";

type NameColumns = Pick<typeof tables.teamsPeople, "id" | "name">;

export const BY_NAME = (row: NameColumns) => [asc(row.name), asc(row.id)];

const NOBODY = { id: { in: [] } } satisfies Filter<"teamsPeople">;

/** The next page of a list in the order of `BY_NAME`, from the last one on the page before. */
export async function whoIsAfter(
  db: Reads<"teamsPeople">,
  personId: string | undefined,
): Promise<Filter<"teamsPeople">> {
  if (!personId) {
    return {};
  }

  const last = await db.query.teamsPeople.findFirst({
    columns: { id: true, name: true },
    where: { id: personId },
  });

  return last
    ? { OR: [{ name: { gt: last.name } }, { id: { gt: last.id }, name: last.name }] }
    : NOBODY;
}
