import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { openSetAsideOf } from "../../library/lessons/redraft-set-aside-lesson";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";

type OfCompany = { lessonIds: readonly string[]; organizationId: string };

/** Whoever had read them read other words. */
export async function forgetRead(
  tx: TransactionClient,
  { lessonIds, organizationId }: OfCompany,
): Promise<void> {
  const client = systemDb(tx, organizationId);

  const courses = await tx.query.courses.findMany({
    columns: { id: true },
    where: { homeChapters: { homeLessons: { id: { in: [...lessonIds] } } }, organizationId },
  });

  const editions = await client.query.teamsEditions.findMany({
    where: { courseId: { in: courses.map(({ id }) => id) } },
  });

  for (const { id, readLessonIds } of editions) {
    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
    await client
      .update(tables.teamsEditions)
      .set({ readLessonIds: readLessonIds.filter((read) => !lessonIds.includes(read)) })
      .where(matching.teamsEditions({ id }));
  }
}

/**
 * In the write that pays for it: a writing run leaves alone what our checks set aside, so a company's own is opened to
 * it again, with as many drafts as a new one. One of Zoonk's is for our staff to open.
 */
export async function openSetAside(
  tx: TransactionClient,
  { lessonIds, organizationId }: OfCompany,
): Promise<void> {
  const opened = await openSetAsideOf(tx, { lessonIds, organizationId });

  if (opened.length > 0) {
    await forgetRead(tx, { lessonIds: opened, organizationId });
  }
}
