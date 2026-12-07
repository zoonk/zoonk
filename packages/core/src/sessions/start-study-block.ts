import { type StudySessionBlock, prisma } from "@zoonk/db";
import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { isPhaseChallengeLocked } from "../checkpoints/_utils/phase-challenge-access";
import { type UsageDecision } from "../entitlements/contract";
import { type WritingNeedsChoice } from "../exams/essays/writing-contract";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { ensureGoalExamWords } from "../library/exams/words/ensure-exam-words";
import { captureSessionSnapshot } from "./_utils/capture-snapshot";
import { loadMapReview } from "./_utils/load-map-review";
import { trackSessionStarted } from "./_utils/session-events";
import {
  StudyBlockStartUnchangedError,
  startBlockInTransaction,
} from "./_utils/start-block-transaction";
import { findOwnedStudyBlock } from "./_utils/study-session-access";
import { isMapReview, readBlockPayload } from "./block-payload";
import { type StudyBlockStartInput } from "./contract";

type StartedStudyBlock = Pick<
  StudySessionBlock,
  "id" | "kind" | "lessonId" | "startedAt" | "status"
>;

export type LessonBlockRefusal = Exclude<UsageDecision, { status: "allowed" }>;

/** On questionsNeeded, requestChallengeQuestions must finish before retrying Start. */
export type StartStudyBlockResult =
  | { block: StartedStudyBlock; status: "ready" }
  | { status: "blockFinished" }
  | { reason: "challenge" | "lessons"; status: "earlierFirst" }
  | { refusal: LessonBlockRefusal; status: "lessonRefused" }
  | { status: "notFound" }
  | { status: "plusRequired" }
  | { status: "preparing" }
  | { status: "questionsNeeded" }
  | { status: "signUpRequired" }
  | { status: "unauthorized" }
  | WritingNeedsChoice;

/** Requires ownership; fills checkpoint questions before starting, and owes the session's preparation. */
export async function startStudyBlock({
  blockId,
  expectedLessonId,
  input,
  sessionId,
  showsMapReview,
}: {
  blockId: string;
  expectedLessonId?: string;
  input: StudyBlockStartInput;
  sessionId: string;
  showsMapReview?: boolean;
}): Promise<StartStudyBlockResult> {
  const owned = await findOwnedStudyBlock({ blockId, sessionId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { block, session, userId } = owned;

  if (block.status === "completed" || block.status === "skipped") {
    return { status: "blockFinished" };
  }

  if (
    session.goal &&
    (await isPhaseChallengeLocked({ block, goalKind: session.goal.kind, userId }))
  ) {
    return { status: "plusRequired" };
  }

  if (session.goal && readBlockPayload(block).checkpoint?.mock) {
    await ensureGoalExamWords(session.goal);
  }

  const snapshotAt = new Date();
  const timeZone = getAnswerTimeZone({ goal: session.goal, timeZone: input.timeZone });

  /** These reads use the global client; finish them before owning any transition locks. */
  const snapshot = session.startedAt
    ? null
    : await captureSessionSnapshot({ goalId: session.goalId, now: snapshotAt, timeZone, userId });

  const startsMapReview =
    showsMapReview && block.status === "pending" && isMapReview(readBlockPayload(block));

  const reviewMaps = startsMapReview
    ? await (session.goal ? loadMapReview({ goal: session.goal, now: snapshotAt }) : [])
    : null;

  const attempt = await safeAsync(() =>
    prisma.$transaction(async (tx) =>
      startBlockInTransaction({
        blockId,
        expectedLessonId,
        input,
        reviewMaps,
        session,
        snapshot,
        timeZone,
        tx,
        userId,
      }),
    ),
  );

  if (attempt.error instanceof StudyBlockStartUnchangedError) {
    return attempt.error.result;
  }

  if (attempt.error) {
    throw attempt.error;
  }

  const result = attempt.data;

  if (result.status !== "ready") {
    return result;
  }

  if (result.opened) {
    trackSessionStarted(result.session);
  }

  if ("lessonClaimed" in result && result.lessonClaimed) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return { block: result.block, status: "ready" };
}
