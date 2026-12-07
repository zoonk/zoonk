import { loadGoalSkillIds } from "../learner/_utils/goal-skill-graph";
import "server-only";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { appendExtraBlocks } from "./_utils/append-extra-blocks";
import { isCurrentSession } from "./_utils/current-session";
import { planExtraBlocks, withSessionAppendLock } from "./_utils/extra-blocks";
import { loadExtraReviewMaps } from "./_utils/extra-review-maps";
import { readBlockLessonStates } from "./_utils/lesson-screens";
import { type StudyBlockView } from "./_utils/session-view";
import { findOwnedStudySession } from "./_utils/study-session-access";
import { type StudySessionTimeZoneInput } from "./contract";
import { getBlockScreen } from "./day-block";
import { type ExtraTimeReason, getExtraTime } from "./extra-time";

export type ExtraStudyBlockResult =
  | { block: StudyBlockView; status: "ready" }
  | { status: "nothingToPractice" }
  | { status: "notFound" }
  | { status: "unauthorized" }
  | { reason: ExtraTimeReason; status: "unavailable" };

/**
 * Adds to the learner's current day only, once its planned work is done or only a scheduled mock remains.
 */
export async function addExtraStudyBlock({
  input,
  sessionId,
  showsMapReview,
}: {
  input: StudySessionTimeZoneInput;
  sessionId: string;
  showsMapReview?: boolean;
}): Promise<ExtraStudyBlockResult> {
  const owned = await findOwnedStudySession(sessionId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { userId } = owned;
  const timeZone = getAnswerTimeZone({ goal: owned.session.goal, timeZone: input.timeZone });

  const skillIds = owned.session.goalId ? await loadGoalSkillIds(owned.session.goalId) : [];

  const reviewMaps = showsMapReview
    ? await loadExtraReviewMaps({ session: owned.session, timeZone })
    : [];

  const added = await withSessionAppendLock<ExtraStudyBlockResult>({
    run: async ({ session, transaction }) => {
      const extraTime = getExtraTime({
        blocks: session.blocks,
        current: isCurrentSession({ now: new Date(), session, timeZone }),
      });

      if (!extraTime.available) {
        return { reason: extraTime.reason, status: "unavailable" };
      }

      const planned = await planExtraBlocks({
        minutes: extraTime.minutes,
        readSkillIds: async () => skillIds,
        reviewMaps,
        session,
        tx: transaction,
        userId,
      });

      if (!planned) {
        return { status: "nothingToPractice" };
      }

      return { block: await appendExtraBlocks({ planned, session, transaction }), status: "ready" };
    },
    session: owned.session,
  });

  if (added.status !== "ready") {
    return added;
  }

  // Read after the append's lock: where a lesson block plays follows its lesson's state.
  const lessonStates = await readBlockLessonStates([added.block]);
  return { ...added, block: { ...added.block, screen: getBlockScreen(added.block, lessonStates) } };
}
