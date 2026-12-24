import "server-only";
import { deleteAllOfSchool } from "./delete-closed-school";
import { readDeletions } from "./deletion-log";
import { deleteAboutChild } from "./forget-child";
import { forgetOldRecords, listSchoolsToTend } from "./forget-old-records";

/**
 * Before anyone opens a restored backup: deletes again what was deleted after it was made, from the log kept
 * outside the database, and then what's too old, which each record says of itself. A deletion from before the
 * backup is in it already, and what came since is someone's.
 */
export async function cleanRestoredBackup({
  madeAt,
}: {
  madeAt: Date;
}): Promise<{ deletions: number; schools: number }> {
  const all = await readDeletions();
  const deletions = all.filter(({ at }) => new Date(at) >= madeAt);

  for (const { personId, schoolId } of deletions) {
    // oxlint-disable-next-line no-await-in-loop -- In the order they were chosen.
    await (personId ? deleteAboutChild({ personId, schoolId }) : deleteAllOfSchool(schoolId));
  }

  const schoolIds = await listSchoolsToTend();

  for (const schoolId of schoolIds) {
    // oxlint-disable-next-line no-await-in-loop -- Each is many small transactions of its own.
    await forgetOldRecords({ schoolId });
  }

  return { deletions: deletions.length, schools: schoolIds.length };
}
