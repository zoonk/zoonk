import "server-only";
import { db, foundRow } from "@zoonk/db";
import { type EarlierLesson, openWrittenLesson } from "../../brands/changes/approved-rewrites";
import { forgetRead } from "./write-anew";

/**
 * Internal workflow bridge: whoever had read the lesson read other words, so it's unread from the moment
 * nobody can open it.
 */
export async function openDraftLesson({
  lessonId,
  run,
}: {
  lessonId: string;
  run: string;
}): Promise<EarlierLesson | null> {
  const earlier = await openWrittenLesson({ lessonId, run });

  if (!earlier) {
    return null;
  }

  const { organizationId } = foundRow(
    await db.query.lessons.findFirst({
      columns: { organizationId: true },
      where: { id: lessonId },
    }),
  );

  if (organizationId) {
    await db.transaction((tx) => forgetRead(tx, { lessonIds: [lessonId], organizationId }));
  }

  return earlier;
}
