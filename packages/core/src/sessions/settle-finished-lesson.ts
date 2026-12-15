import "server-only";
import { prisma } from "@zoonk/db";
import { type ProgressChange } from "../stats/credit-activity";
import { type StudyBlockCompletion } from "./completion-contract";
import { finishLessonBlock } from "./finish-study-block";

/** Internal authenticated caller, for the block the lesson's completion finished in its own transaction; settles that block's day and returns its moment. */
export async function settleFinishedLesson({
  blockId,
  energy,
  saved,
  timeZone,
  userId,
}: {
  blockId: string;
  /** Energy before and after the lesson, when its completion just added it (not on a replay). */
  energy?: ProgressChange | null;
  saved: NonNullable<Parameters<typeof finishLessonBlock>[0]["saved"]>;
  timeZone: string;
  userId: string;
}): Promise<StudyBlockCompletion | null> {
  const found = await prisma.studySessionBlock.findFirst({
    include: { session: { include: { goal: true } } },
    where: { id: blockId, session: { userId } },
  });

  if (!found) {
    return null;
  }

  const { session, ...block } = found;

  const result = await finishLessonBlock({ block, energy, saved, session, timeZone, userId });

  return result.status === "ready" ? result.completion : null;
}
