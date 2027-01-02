import { db, eq, tables } from "@zoonk/db";
import { type SystemDb } from "../access/system-db";
import { type PointCourse } from "../trainings/points/read-points";
import { endWork } from "./end-work";

/** The lesson's words are there, and the run that wrote them ended. */
export async function finishWriting(
  client: SystemDb,
  { lessonId, ...course }: PointCourse & { lessonId: string },
): Promise<void> {
  await db
    .update(tables.lessons)
    .set({ contentStatus: "completed" })
    .where(eq(tables.lessons.id, lessonId));

  await endWork(client, course);
}
