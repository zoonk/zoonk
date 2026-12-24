import "server-only";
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
  await db.$queryRaw`SELECT id FROM schools WHERE id = ${schoolId}::uuid FOR UPDATE`;

  const { settings } = await db.school.findUniqueOrThrow({
    select: { settings: true },
    where: { id: schoolId },
  });

  const before = readSchoolSettings(settings);
  const after = readSchoolSettings({ ...before, ...toNext(before) });
  await db.school.update({ data: { settings: after }, where: { id: schoolId } });
  return { after, before };
}
