import "server-only";
import { type Guardian, eq, foundRow, sql, tables } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { toJson } from "../work/to-json";

type Asker = Pick<Guardian, "asked" | "id">;

const askedSchema = z.looseObject({
  /** Sealed, since it's about a child's health. */
  alert: z.object({ id: z.string(), words: z.string() }).nullable().default(null),
});

const readAsked = ({ asked }: Pick<Guardian, "asked">) => askedSchema.parse(asked ?? {});

/** What this adult said is wrong or missing in what everyone knows about their child. */
export function readAskedAlert(guardian: Pick<Guardian, "asked">) {
  return readAsked(guardian).alert;
}

/** Held until the change is saved, so two of a family's requests at once never lose one. */
export async function holdGuardians(db: SchoolsDb, childIds: readonly string[]): Promise<void> {
  await db.execute(sql`
    SELECT id FROM guardians WHERE child_id = ANY (${sql.param([...childIds])}::uuid[]) ORDER BY id FOR UPDATE`);
}

/** It shares `Guardian.asked` with what a family asks about its adults, so the rest stays as it is. */
export async function saveAskedAlert({
  alert,
  db,
  guardian,
}: {
  alert: { id: string; words: string } | null;
  db: SchoolsDb;
  guardian: Asker;
}): Promise<void> {
  foundRow(
    await db
      .update(tables.guardians)
      .set({ asked: toJson({ ...readAsked(guardian), alert }) })
      .where(eq(tables.guardians.id, guardian.id))
      .returning({ id: tables.guardians.id }),
  );
}
