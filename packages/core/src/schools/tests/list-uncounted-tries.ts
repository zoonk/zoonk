import "server-only";
import { sql } from "@zoonk/db";
import { listRunningTries } from "./list-running-tries";

/**
 * The tries at a test that say nothing of what a student knows, for a query that counts answers to leave out: one this
 * person may not read yet, and one they did again since. The last one they ended is what counts, even handed in empty.
 */
export async function listUncountedTries(
  asked: Parameters<typeof listRunningTries>[0],
): Promise<string[]> {
  const running = await listRunningTries(asked);

  const doneAgain = await asked.db.query.works.findMany({
    columns: { id: true },
    where: {
      RAW: ({ assignmentId, enrollmentId, try: number }) => sql`EXISTS (
        SELECT FROM works later
        WHERE later.assignment_id = ${assignmentId} AND later.enrollment_id = ${enrollmentId}
          AND later.try > ${number} AND later.id <> ALL (${sql.param(running)}::uuid[]))`,
      assignment: { AND: [asked.where], kind: "test" },
    },
  });

  return [...running, ...doneAgain.map(({ id }) => id)];
}
