import "server-only";
import { sql, tables } from "@zoonk/db";
import { type z } from "zod";
import { inTurn } from "../../../_utils/in-turn";
import { matching } from "../../access/matching";
import { type SystemDb } from "../../access/system-db";
import { NO_INVITATION } from "../tokens";
import { type personFieldsSchema } from "./list-contract";

type Fields = z.output<typeof personFieldsSchema>;

/** What a list says of each person, in one write for everybody it says the same kind of thing about. */
export async function savePeople(
  db: SystemDb,
  people: readonly { fields: Fields; id: string }[],
): Promise<void> {
  const alike = Map.groupBy(
    people.filter(({ fields }) => Object.keys(fields).length > 0),
    ({ fields }) => Object.keys(fields).toSorted().join(","),
  );

  await inTurn(alike, async ([names, same]) => {
    const said = JSON.stringify(Object.fromEntries(same.map(({ fields, id }) => [id, fields])));

    const toColumn = (name: string) => {
      const value = sql`${said}::jsonb -> ${tables.teamsPeople.id}::text ->> ${name}::text`;
      return [name, name === "firstDay" ? sql`(${value})::date` : sql`(${value})`] as const;
    };

    const columns = names.split(",");

    await db
      .update(tables.teamsPeople)
      .set({
        ...Object.fromEntries(columns.map((name) => toColumn(name))),
        ...(columns.includes("email") && NO_INVITATION),
      })
      .where(matching.teamsPeople({ id: { in: same.map(({ id }) => id) } }));
  });
}
