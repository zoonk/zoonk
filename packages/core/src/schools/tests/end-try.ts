import "server-only";
import { matching, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { oweTallies } from "../results/owe-tallies";

/** Ends a try: what waits for the teacher goes to them, a test all read by code is finished, and it counts as use. */
export async function endTry({
  db,
  finishedAt,
  workId,
}: {
  db: SchoolsDb;
  finishedAt: Date;
  workId: string;
}): Promise<void> {
  const waiting = await db.$count(
    tables.workAnswers,
    matching.workAnswers({ verdict: "waiting", workId }),
  );

  const ended = await db
    .update(tables.works)
    .set({ finishedAt, state: waiting > 0 ? "handedIn" : "finished" })
    .where(matching.works({ id: workId, state: "started" }))
    .returning({ assignmentId: tables.works.assignmentId });

  await oweTallies(db, { assignmentIds: ended.map(({ assignmentId }) => assignmentId) });
}
