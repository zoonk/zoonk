import "server-only";
import { listBegunSchoolWork } from "../due/school-due";
import { deleteAllOfSchool, deleteClosedSchool } from "./delete-closed-school";
import { readDeletions } from "./deletion-log";
import { deleteAboutChild, forgetChild } from "./forget-child";

/** What was halfway when the backup was made. Its log is from before, so only the copy says it isn't done. */
async function finishBegun(): Promise<number> {
  const begun = await listBegunSchoolWork();

  for (const { kind, rowId, schoolId } of begun) {
    // oxlint-disable-next-line no-await-in-loop -- In the order they began.
    await (kind === "deleteSchool"
      ? deleteClosedSchool(schoolId)
      : forgetChild({ personId: rowId, schoolId }));
  }

  return begun.length;
}

/**
 * In a restored backup, what somebody chose to delete after it was made, from the log kept outside the database,
 * and what had begun. A deletion that ended before the backup is in it already, and what came since is someone's.
 */
export async function repeatDeletions({ madeAt }: { madeAt: Date }): Promise<number> {
  const all = await readDeletions();
  const deletions = all.filter(({ at }) => new Date(at) >= madeAt);

  for (const { personId, schoolId } of deletions) {
    // oxlint-disable-next-line no-await-in-loop -- In the order they were chosen.
    await (personId ? deleteAboutChild({ personId, schoolId }) : deleteAllOfSchool(schoolId));
  }

  return deletions.length + (await finishBegun());
}
