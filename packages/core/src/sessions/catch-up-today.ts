import "server-only";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { withCappedNext } from "./_utils/capped-next";
import { loadLaterCatchUp } from "./_utils/catch-up";
import { withSessionAppendLock } from "./_utils/extra-blocks";
import { loadStudySessionView } from "./_utils/load-session-view";
import { toLessonBlock } from "./_utils/session-lessons";
import { type StudySessionView } from "./_utils/session-view";
import { findOwnedStudySession } from "./_utils/study-session-access";
import { sumBlockMinutes } from "./block-minutes";
import { type StudySessionTimeZoneInput } from "./contract";

export type CatchUpTodayResult =
  | { session: StudySessionView; status: "ready" }
  | { status: "nothingToCatchUp" | "notFound" | "unauthorized" };

export async function catchUpToday({
  input,
  sessionId,
}: {
  input: StudySessionTimeZoneInput;
  sessionId: string;
}): Promise<CatchUpTodayResult> {
  const owned = await findOwnedStudySession(sessionId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { userId } = owned;
  const timeZone = getAnswerTimeZone({ goal: owned.session.goal, timeZone: input.timeZone });
  const day = await loadStudySessionView({ session: owned.session, timeZone, userId });

  if (!day.catchUp?.later.offered) {
    return { status: "nothingToCatchUp" };
  }

  const added = await withSessionAppendLock({
    run: async ({ session, transaction }) => {
      const { lessons } = await loadLaterCatchUp({
        blocks: session.blocks,
        goalId: session.goalId,
        tx: transaction,
      });

      if (lessons.length === 0) {
        return false;
      }

      const first = Math.max(-1, ...session.blocks.map((block) => block.position)) + 1;

      const planned = lessons.map((lesson) => {
        const block = toLessonBlock(lesson, false);
        return { ...block, payload: { ...block.payload, ...(session.endedAt && { extra: true }) } };
      });

      await transaction.studySessionBlock.createMany({
        data: planned.map((block, index) => ({
          ...block,
          position: first + index,
          sessionId: session.id,
        })),
      });

      await transaction.studySession.update({
        data: {
          plannedMinutes: session.plannedMinutes + (session.endedAt ? 0 : sumBlockMinutes(planned)),
          status: "active",
        },
        where: { id: session.id },
      });

      return true;
    },
    session: owned.session,
  });

  if (!added) {
    return { status: "nothingToCatchUp" };
  }

  const fresh = await findOwnedStudySession(sessionId);

  if (fresh.status !== "ready") {
    return fresh;
  }

  const view = await loadStudySessionView({ session: fresh.session, timeZone, userId });
  const { view: session } = await withCappedNext({ userId, view });
  return { session, status: "ready" };
}
