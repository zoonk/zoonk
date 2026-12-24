import "server-only";
import { type TransactionClient } from "@zoonk/db";

export async function findNextChapterId(
  db: Pick<TransactionClient, "courseChapter">,
  { chapterId, courseId }: { chapterId: string; courseId: string },
): Promise<string | null> {
  const placed = await db.courseChapter.findMany({
    orderBy: [{ level: "asc" }, { position: "asc" }],
    select: { chapterId: true },
    where: { courseId },
  });

  const index = placed.findIndex((chapter) => chapter.chapterId === chapterId);
  return index === -1 ? null : (placed[index + 1]?.chapterId ?? null);
}
