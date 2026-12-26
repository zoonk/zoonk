import { foundRow } from "@zoonk/db";
import { type SystemDb } from "../access/system-db";
import { readBrief } from "../trainings/brief";
import { endCheck } from "../trainings/points/place-points";
import { type PointCourse } from "../trainings/points/read-points";
import { closeWork } from "../writing/course-work";

/** What the run of the last ask does as it ends: a look that found nothing new, and its mark taken out. */
export async function endWork(db: SystemDb, course: PointCourse): Promise<void> {
  const { brief } = foundRow(
    await db.query.teamsTrainings.findFirst({ where: { id: course.trainingId } }),
  );

  await endCheck({ ...course, startedAt: new Date().toISOString(), unjudged: [] });
  await closeWork({ ...course, by: readBrief(brief).going.at(-1)?.by ?? "" });
}
