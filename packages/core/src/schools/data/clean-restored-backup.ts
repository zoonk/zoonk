import "server-only";
import { deleteSchoolForGood } from "./delete-closed-school";
import { readDeletions } from "./deletion-log";
import { forgetChild } from "./forget-child";
import { forgetOldRecords, listSchoolsToTend } from "./forget-old-records";

/**
 * Before anyone opens a restored backup: deletes again what somebody chose to delete, from the log kept outside
 * the database, and then what's too old, which each record says of itself.
 */
export async function cleanRestoredBackup(): Promise<{ deletions: number; schools: number }> {
  const deletions = await readDeletions();

  for (const { personId, schoolId } of deletions) {
    // oxlint-disable-next-line no-await-in-loop -- In the order they were chosen.
    await (personId
      ? forgetChild({ personId, schoolId }, { isLogged: true })
      : deleteSchoolForGood(schoolId, { isLogged: true }));
  }

  const schoolIds = await listSchoolsToTend();

  for (const schoolId of schoolIds) {
    // oxlint-disable-next-line no-await-in-loop -- Each is many small transactions of its own.
    await forgetOldRecords({ schoolId });
  }

  return { deletions: deletions.length, schools: schoolIds.length };
}
