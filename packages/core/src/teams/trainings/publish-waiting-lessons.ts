import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { type WaitingLesson, publishWaitingLesson } from "../writing/waiting-lessons";

/** Puts new versions in their lessons' place. What somebody read of a new version, they read of the lesson. */
export async function publishWaitingLessons(
  tx: TransactionClient,
  {
    edition,
    waiting,
  }: {
    edition: { id: string; organizationId: string; readLessonIds: string[] };
    waiting: readonly WaitingLesson[];
  },
): Promise<void> {
  for (const lesson of waiting) {
    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
    await publishWaitingLesson(tx, lesson);
  }

  const published = new Map(waiting.map(({ id, lessonId }) => [id, lessonId]));
  const replaced = new Set(published.values());

  const readLessonIds = [
    ...edition.readLessonIds.filter((id) => !published.has(id) && !replaced.has(id)),
    ...edition.readLessonIds.flatMap((id) => published.get(id) ?? []),
  ];

  await systemDb(tx, edition.organizationId).teamsEdition.updateMany({
    data: { readLessonIds },
    where: { id: edition.id },
  });
}
