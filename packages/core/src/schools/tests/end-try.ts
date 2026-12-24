import "server-only";
import { type SchoolsDb } from "../access/in-schools";

/** Ends a try: what waits for the teacher goes to them, and a test all read by code is finished. */
export async function endTry({
  db,
  finishedAt,
  workId,
}: {
  db: SchoolsDb;
  finishedAt: Date;
  workId: string;
}): Promise<void> {
  const waiting = await db.workAnswer.count({ where: { verdict: "waiting", workId } });

  await db.work.updateMany({
    data: { finishedAt, state: waiting > 0 ? "handedIn" : "finished" },
    where: { id: workId, state: "started" },
  });
}
