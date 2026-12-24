import "server-only";
import { runResultSchema } from "../../../practice/practice-run";
import { type OwnDb } from "../../access/own-db";

/**
 * The lessons of a course their last practice says they missed, so the rest are ones they know. It's on their own
 * practice, which the company never reads. Null while no practice says it.
 */
export async function readMissed(db: OwnDb, workId: string): Promise<ReadonlySet<string> | null> {
  const runs = await db.practiceRun.findMany({
    orderBy: [{ endedAt: "desc" }, { id: "desc" }],
    where: { endedAt: { not: null }, workId },
  });

  const [last] = runs.flatMap(({ result }) => runResultSchema.parse(result ?? {}).review ?? []);
  return last?.knowsTheRest ? new Set(last.lessons.map(({ lessonId }) => lessonId)) : null;
}
