import "server-only";
import { db, tables } from "@zoonk/db";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { findTeachableCourse } from "../trainings/find-teachable-course";

/** Whoever said yes opened every lesson before it was a course, so nobody opens them again. */
export async function readyNewCourse({
  courseId,
  organizationId,
}: {
  courseId: string;
  organizationId: string;
}): Promise<void> {
  const course = await findTeachableCourse(db, { courseId, organizationId });

  await systemDb(db, organizationId)
    .update(tables.teamsEditions)
    .set({ readLessonIds: course?.lessons.map(({ id }) => id) ?? [] })
    .where(matching.teamsEditions({ courseId, readLessonIds: { eq: [] } }));
}
