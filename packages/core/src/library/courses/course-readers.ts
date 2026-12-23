import "server-only";
import { prisma } from "@zoonk/db";
import { type PrivateTo, toCourseReaders } from "../private-to";

/** Internal workflow bridge: who may read what's written about a course. */
export async function getCourseReaders(courseId: string): Promise<PrivateTo> {
  const course = await prisma.course.findUniqueOrThrow({
    select: { organizationId: true, userId: true, visibility: true },
    where: { id: courseId },
  });

  return toCourseReaders(course);
}
