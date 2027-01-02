import { db, eq, foundRow, tables } from "@zoonk/db";
import { type SchoolSettings, schoolSettingsSchema } from "../schools/school-settings";

/** Puts these in a school's settings, beside what's there. */
export async function setSettings(id: string, changed: Partial<SchoolSettings>): Promise<void> {
  const { settings } = foundRow(await db.query.schools.findFirst({ where: { id } }));

  await db
    .update(tables.schools)
    .set({ settings: { ...schoolSettingsSchema.parse(settings), ...changed } })
    .where(eq(tables.schools.id, id));
}
