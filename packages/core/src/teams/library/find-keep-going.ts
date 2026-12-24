import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { findPlus } from "../../plus/find-plus";
import { type OwnDb } from "../access/own-db";
import { findNextChapterId } from "./next-chapter";

export type KeepGoing = { chapterId: string | null; courseId: string };

/**
 * Where a course of zoonk.com's goes on, for somebody who may learn anything on their own Zoonk: the chapter after
 * the ones they were given. It says nothing of what they have there, which nobody here reads.
 */
export async function findKeepGoing(
  { db, tx }: { db: Pick<OwnDb, "teamsEdition">; tx: TransactionClient },
  {
    language,
    now,
    trainingId,
    userId,
  }: { language: string; now: Date; trainingId: string; userId: string },
): Promise<KeepGoing | null> {
  const edition = await db.teamsEdition.findFirst({ where: { language, trainingId } });

  const course =
    edition &&
    (await tx.course.findFirst({
      select: { id: true },
      where: {
        archivedAt: null,
        id: edition.courseId,
        isPublished: true,
        organization: { slug: AI_ORG_SLUG },
        visibility: "public",
      },
    }));

  // A language they were given covers nothing else.
  if (!course || !(await findPlus({ db: tx, now, subject: { language: null }, userId }))) {
    return null;
  }

  const last = edition.chapterIds.at(-1);

  return {
    chapterId: last ? await findNextChapterId(tx, { chapterId: last, courseId: course.id }) : null,
    courseId: course.id,
  };
}
