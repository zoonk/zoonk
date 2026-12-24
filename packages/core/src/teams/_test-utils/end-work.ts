import { type SystemDb } from "../access/system-db";
import { readBrief } from "../trainings/brief";
import { type PointCourse } from "../trainings/points/read-points";
import { closeWork } from "../writing/course-work";

/** What the run of the last ask does when it ends. */
export async function endWork(db: SystemDb, course: PointCourse): Promise<void> {
  const { brief } = await db.teamsTraining.findFirstOrThrow({ where: { id: course.trainingId } });
  await closeWork({ ...course, by: readBrief(brief).going[course.courseId]?.by ?? "" });
}
