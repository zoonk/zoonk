import "server-only";
import { prisma } from "@zoonk/db";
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
  const course = await findTeachableCourse(prisma, { courseId, organizationId });

  await systemDb(prisma, organizationId).teamsEdition.updateMany({
    data: { readLessonIds: course?.lessons.map(({ id }) => id) ?? [] },
    where: { courseId, readLessonIds: { isEmpty: true } },
  });
}
