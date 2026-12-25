import "server-only";
import { prisma } from "@zoonk/db";

/** The course the catalog lists in place of this one; null when it's listed itself. */
export async function findListedAsId(courseId: string): Promise<string | null> {
  const course = await prisma.course.findUnique({
    select: { listedAsId: true },
    where: { id: courseId },
  });

  return course?.listedAsId ?? null;
}

/** Others are listed as it, so it can start before anyone outlined it. */
export async function isListingCourse(courseId: string): Promise<boolean> {
  return (await prisma.course.count({ where: { listedAsId: courseId } })) > 0;
}
