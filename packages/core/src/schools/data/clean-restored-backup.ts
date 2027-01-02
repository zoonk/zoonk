import "server-only";
import { forgetOldRecords, listSchoolsToTend } from "./forget-old-records";
import { repeatDeletions } from "./repeat-deletions";

/** Before anyone opens a restored backup: repeats its deletions, and then deletes what's too old by now. */
export async function cleanRestoredBackup({
  madeAt,
}: {
  madeAt: Date;
}): Promise<{ deletions: number; schools: number }> {
  const deletions = await repeatDeletions({ madeAt });
  const schoolIds = await listSchoolsToTend();

  for (const schoolId of schoolIds) {
    // oxlint-disable-next-line no-await-in-loop -- Each is many small transactions of its own.
    await forgetOldRecords({ schoolId });
  }

  return { deletions, schools: schoolIds.length };
}
