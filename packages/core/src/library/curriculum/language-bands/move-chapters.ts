import "server-only";
import { type CourseLevel, type TransactionClient, matching, sql, tables } from "@zoonk/db";
import { type NewBandChapter } from "./replace-band";

/**
 * What left the course goes by a name of its own, since the next goal's outline can ask for a
 * chapter or a lesson with the very identity an old one had, and would get the old one back.
 */
async function giveUpIdentities(tx: TransactionClient, chapterIds: string[]): Promise<void> {
  const identityKey = sql`'replaced:' || id`;

  await tx
    .update(tables.chapters)
    .set({ identityKey })
    .where(matching.chapters({ id: { in: chapterIds } }));

  await tx
    .update(tables.lessons)
    .set({ identityKey })
    .where(
      matching.lessons({
        chapters: { chapterId: { in: chapterIds } },
        homeChapterId: { in: chapterIds },
      }),
    );
}

/** The old chapters give their places to the new ones; any the band got since follows them. */
export async function moveChapters(
  tx: TransactionClient,
  {
    chapters,
    courseId,
    level,
    oldIds,
  }: {
    chapters: readonly NewBandChapter[];
    courseId: string;
    level: CourseLevel;
    /** The old chapters, which leave. */
    oldIds: string[];
  },
): Promise<void> {
  await tx
    .delete(tables.courseChapters)
    .where(matching.courseChapters({ chapterId: { in: oldIds }, courseId }));

  await giveUpIdentities(tx, oldIds);

  const kept = await tx.query.courseChapters.findMany({
    columns: { chapterId: true, position: true },
    orderBy: { position: "desc" },
    where: { courseId, level },
  });

  const shift = chapters.length;

  for (const { chapterId, position } of kept) {
    // oxlint-disable-next-line no-await-in-loop -- From the last one, so no two ever share a place.
    await tx
      .update(tables.courseChapters)
      .set({ position: position + shift })
      .where(matching.courseChapters({ chapterId, courseId }));
  }

  await tx
    .insert(tables.courseChapters)
    .values(chapters.map(({ chapterId }, position) => ({ chapterId, courseId, level, position })));
}
