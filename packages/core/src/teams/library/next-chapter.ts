import "server-only";
import { asc, type TransactionClient } from "@zoonk/db";

export async function findNextChapterId(
  db: TransactionClient,
  { chapterId, courseId }: { chapterId: string; courseId: string },
): Promise<string | null> {
  const placed = await db.query.courseChapters.findMany({
    columns: { chapterId: true },
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { courseId },
  });

  const index = placed.findIndex((chapter) => chapter.chapterId === chapterId);
  return index === -1 ? null : (placed[index + 1]?.chapterId ?? null);
}
