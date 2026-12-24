import "server-only";
import { prisma } from "@zoonk/db";
import { type PrivateTo, toCourseReaders } from "../private-to";

/** Internal workflow bridge: who may read what's written about a course. */
export async function getCourseReaders(courseId: string): Promise<PrivateTo> {
  const course = await prisma.orm.public.Course.where({ id: courseId })
    .select("organizationId", "userId", "visibility")
    .firstOrThrow();

  return toCourseReaders(course);
}
