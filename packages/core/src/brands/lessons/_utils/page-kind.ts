import "server-only";
import { type AcademyCourseKind, type Filter, type TransactionClient } from "@zoonk/db";

/** What a course on the company's page is for, or null for one that isn't on it, such as a team's. */
export async function findPageKind(
  db: TransactionClient,
  course: Filter<"courses">,
): Promise<AcademyCourseKind | null> {
  const place = await db.query.academyCourses.findFirst({
    columns: { kind: true },
    // A lesson several courses have is what the first one made it.
    orderBy: { courseId: "asc" },
    where: { course: { ...course, archivedAt: { isNull: true } } },
    with: { original: { columns: { kind: true } } },
  });

  return place ? (place.kind ?? place.original?.kind ?? "why") : null;
}
