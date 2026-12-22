import { type StudySessionBlock, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import "server-only";
import { getAllowanceCacheTag } from "../cache/tags";
import { isCallLocked } from "../checkpoints/_utils/call-access";
import { type UsageDecision } from "../entitlements/contract";
import { type WritingNeedsChoice } from "../exams/essays/writing-contract";
import { loadAnytimeMockSetup } from "../exams/mocks/_utils/anytime-mock-setup";
import { oweMockPaper } from "../exams/mocks/_utils/mock-supply-request";
import { type MockShape } from "../exams/mocks/mock-contract";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import {
  StudyBlockStartUnchangedError,
  startBlockInTransaction,
} from "./_utils/start-block-transaction";
import { findOwnedStudyBlock } from "./_utils/study-session-access";
import { readBlockPayload } from "./block-payload";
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

/** Starts or resumes a block the learner owns. */
export async function startStudyBlock({
  blockId,
  expectedLessonId,
  input,
  sessionId,
}: {
  blockId: string;
  expectedLessonId?: string;
  input: StudyBlockStartInput;
  sessionId: string;
}): Promise<StartStudyBlockResult> {
  const owned = await findOwnedStudyBlock({ blockId, sessionId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { block, session, userId } = owned;

  if (block.status !== "active") {
    return { status: "blockFinished" };
  }

  if (session.goal && (await isCallLocked({ block, goalKind: session.goal.kind, userId }))) {
    return { status: "plusRequired" };
  }

  const timeZone = getAnswerTimeZone({ goal: session.goal, timeZone: input.timeZone });

  const mockSetup =
    session.goal && readBlockPayload(block).checkpoint?.mock
      ? await loadAnytimeMockSetup({ goal: session.goal, wording: "store" })
      : undefined;

  const attempt = await safeAsync(() =>
    prisma.$transaction(async (tx) => {
      const result = await startBlockInTransaction({
        blockId,
        expectedLessonId,
        input,
        mockSetup,
        session,
        timeZone,
        tx,
        userId,
      });

      if (result.status === "preparing" && session.goal) {
        await oweMockPaper({ goal: session.goal, paper: result.paper, planned: true, tx });
      }

      return result;
    }),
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

  if ("lessonClaimed" in result && result.lessonClaimed) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return { block: result.block, status: "ready" };
}
