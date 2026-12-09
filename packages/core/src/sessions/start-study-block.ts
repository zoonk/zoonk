import { type StudySessionBlock, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import "server-only";
import { getAllowanceCacheTag } from "../cache/tags";
import { isPhaseChallengeLocked } from "../checkpoints/_utils/phase-challenge-access";
import { type UsageDecision } from "../entitlements/contract";
import { type WritingNeedsChoice } from "../exams/essays/writing-contract";
import { loadAnytimeMockSetup } from "../exams/mocks/_utils/anytime-mock-setup";
import { oweMockPaper } from "../exams/mocks/_utils/mock-supply-request";
import { type MockShape } from "../exams/mocks/mock-contract";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { writeLearnerChange } from "../learner/_utils/write-learner-change";
import { loadMapReview } from "./_utils/load-map-review";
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
  | { refusal: LessonBlockRefusal; status: "lessonRefused" }
  | { status: "notFound" }
  | { status: "plusRequired" }
  | { paper: MockShape; status: "preparing" }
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

  if (block.status !== "active") {
    return { status: "blockFinished" };
  }

  if (
    session.goal &&
    (await isPhaseChallengeLocked({ block, goalKind: session.goal.kind, userId }))
  ) {
    return { status: "plusRequired" };
  }

  const snapshotAt = new Date();
  const timeZone = getAnswerTimeZone({ goal: session.goal, timeZone: input.timeZone });

  const startsMapReview =
    showsMapReview && !block.startedAt && isMapReview(readBlockPayload(block));

  const reviewMaps = startsMapReview
    ? await (session.goal ? loadMapReview({ goal: session.goal, now: snapshotAt }) : [])
    : null;

  const mockSetup =
    session.goal && readBlockPayload(block).checkpoint?.mock
      ? await loadAnytimeMockSetup({ goal: session.goal, wording: "store" })
      : undefined;

  const attempt = await safeAsync(() =>
    prisma.$transaction(async (tx) =>
      startBlockInTransaction({
        blockId,
        expectedLessonId,
        input,
        mockSetup,
        reviewMaps,
        session,
        timeZone,
        tx,
        userId,
      }),
    ),
  );

  if (attempt.error instanceof StudyBlockStartUnchangedError) {
    const { result } = attempt.error;

    if (result.status === "preparing" && session.goal) {
      const { goal } = session;
      await writeLearnerChange({ userId }, (tx) => oweMockPaper({ goal, paper: result.paper, tx }));
    }

    return result;
  }

  if (attempt.error) {
    throw attempt.error;
  }

  const result = attempt.data;

  if (result.status !== "ready") {
    return result;
  }

  if ("lessonClaimed" in result && result.lessonClaimed) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return { block: result.block, status: "ready" };
}
