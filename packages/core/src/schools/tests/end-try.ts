import "server-only";
import { matching, tables } from "@zoonk/db";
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
  const waiting = await db.$count(
    tables.workAnswers,
    matching.workAnswers({ verdict: "waiting", workId }),
  );

  await db
    .update(tables.works)
    .set({ finishedAt, state: waiting > 0 ? "handedIn" : "finished" })
    .where(matching.works({ id: workId, state: "started" }));
}
