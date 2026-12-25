import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { type z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import {
  type SchoolSettings,
  readSchoolSettings,
  type schoolSettingsSchema,
} from "../schools/school-settings";

/** Held until the change is saved, so two people changing settings at once don't lose either's. */
export async function changeSettings(
  db: SchoolsDb,
  {
    schoolId,
    toNext,
  }: {
    schoolId: string;
    toNext: (settings: SchoolSettings) => Partial<z.input<typeof schoolSettingsSchema>>;
  },
): Promise<{ after: SchoolSettings; before: SchoolSettings }> {
  await db.execute(sql`SELECT id FROM schools WHERE id = ${schoolId}::uuid FOR UPDATE`);

  const { settings } = foundRow(
    await db.query.schools.findFirst({ columns: { settings: true }, where: { id: schoolId } }),
  );

  const before = readSchoolSettings(settings);
  const after = readSchoolSettings({ ...before, ...toNext(before) });

  foundRow(
    await db
      .update(tables.schools)
      .set({ settings: after })
      .where(eq(tables.schools.id, schoolId))
      .returning({ id: tables.schools.id }),
  );

  return { after, before };
}
