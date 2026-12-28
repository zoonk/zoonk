import "server-only";
import { asc, eq, sql } from "@zoonk/db";
import { changeOwnPage } from "./_utils/change-own-page";
import { SECTION_TABLES } from "./_utils/page-writes";
import { claimSkillRows } from "./_utils/skill-rows";
import { type PageOrderInput } from "./inputs";

/** Jobs and schools have no order of their own: their dates give it. */
export async function orderPageRows({ ids, section }: PageOrderInput) {
  return changeOwnPage({ about: [`${section}:order`], input: ids }, async ({ tx, userId }) => {
    if (section === "skills" && !(await claimSkillRows(tx, { ids, userId }))) {
      return { status: "notFound" };
    }

    const table = SECTION_TABLES[section];

    const rows = await tx
      .select({ id: table.id, position: table.position })
      .from(table)
      .where(eq(table.userId, userId))
      .orderBy(asc(table.position), asc(table.id));

    const positions = new Map(rows.map((row) => [row.id, row.position]));

    if (ids.some((id) => !positions.has(id))) {
      return { status: "notFound" };
    }

    const order = [...new Set([...ids, ...positions.keys()])];

    const moved = order.flatMap((id, position) =>
      positions.get(id) === position ? [] : [{ id, position }],
    );

    if (moved.length > 0) {
      await tx.execute(sql`
        UPDATE ${table} SET position = moved.position
        FROM unnest(
          ${sql.param(moved.map(({ id }) => id))}::uuid[],
          ${sql.param(moved.map(({ position }) => position))}::smallint[]
        ) moved (id, position)
        WHERE ${table}.id = moved.id
      `);
    }

    return { changed: moved.length > 0, id: null, status: "saved" };
  });
}
