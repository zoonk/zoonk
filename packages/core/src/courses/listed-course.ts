import "server-only";
import { db, matching, tables } from "@zoonk/db";

/** The course the catalog lists in place of this one; null when it's listed itself. */
export async function findListedAsId(courseId: string): Promise<string | null> {
  const course = await db.query.courses.findFirst({
    columns: { listedAsId: true },
    where: { id: courseId },
  });

  return course?.listedAsId ?? null;
}

/** Others are listed as it, so it can start before anyone outlined it. */
export async function isListingCourse(courseId: string): Promise<boolean> {
  return (await db.$count(tables.courses, matching.courses({ listedAsId: courseId }))) > 0;
}
