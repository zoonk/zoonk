import "server-only";
import { db, foundRow } from "@zoonk/db";
import { type PrivateTo, toCourseReaders } from "../private-to";

/** Internal workflow bridge: who may read what's written about a course. */
export async function getCourseReaders(courseId: string): Promise<PrivateTo> {
  const course = foundRow(
    await db.query.courses.findFirst({
      columns: { organizationId: true, userId: true, visibility: true },
      where: { id: courseId },
    }),
  );

  return toCourseReaders(course);
}
