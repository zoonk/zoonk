import "server-only";
import { type Work, sql } from "@zoonk/db";
import { listRunningTries } from "./list-running-tries";

/** When a try was over, its time running out included. */
const endOf = ({
  endsAt,
  finishedAt,
  startedAt,
}: Record<keyof Pick<Work, "endsAt" | "finishedAt" | "startedAt">, unknown>) =>
  sql`COALESCE(${finishedAt}, ${endsAt}, ${startedAt})`;

const LATER = {
  endsAt: sql`later.ends_at`,
  finishedAt: sql`later.finished_at`,
  startedAt: sql`later.started_at`,
};

/**
 * The tries at a test that say nothing of what a student knows, for a query that counts answers to leave out: one this
 * person may not read yet, and one they did again since. The last one they ended is what counts, even handed in empty.
 */
export async function listUncountedTries({
  until = null,
  ...asked
}: Parameters<typeof listRunningTries>[0] & {
  /** What counted at that moment, such as a term's end, whatever they did again later. */
  until?: Date | null;
}): Promise<string[]> {
  const running = await listRunningTries(asked);

  const replaced = await asked.db.query.works.findMany({
    columns: { id: true },
    where: {
      RAW: (work) => sql`(
        EXISTS (
          SELECT FROM works later
          WHERE later.assignment_id = ${work.assignmentId} AND later.enrollment_id = ${work.enrollmentId}
            AND later.try > ${work.try} AND later.id <> ALL (${sql.param(running)}::uuid[])
            AND (${until}::timestamp IS NULL OR ${endOf(LATER)} < ${until}::timestamp)
        ) OR ${endOf(work)} >= ${until}::timestamp
      )`,
      assignment: { AND: [asked.where], kind: "test" },
    },
  });

  return [...running, ...replaced.map(({ id }) => id)];
}
