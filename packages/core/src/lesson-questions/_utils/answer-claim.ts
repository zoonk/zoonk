import "server-only";
import { type LessonQuestion, type TransactionClient, type TutorSharedAnswer } from "@zoonk/db";
import { refundUsageInTransaction } from "../../entitlements/_utils/refund-usage-in-transaction";
import { getPriorTurns, hasBlockingQuestion } from "./answer-turns";
import { parseLessonQuestionContextSnapshot } from "./context-snapshot-schema";
import { lessonQuestionResourceOmit, lessonQuestionResourceQuery } from "./question-resource";
import { getSharedAnswerKey } from "./shared-answers";
import { lockLessonQuestionThread } from "./thread-lock";
import { decideTutorAudience } from "./tutor-audience";
import { getTutorModel } from "./tutor-model";
import { getTutorNeeds } from "./tutor-needs";

const STALE_GENERATION_MILLISECONDS = 2 * 60 * 1000;

function getStaleGenerationBoundary(now: Date): Date {
  return new Date(now.getTime() - STALE_GENERATION_MILLISECONDS);
}

function isQuestionClaimable({
  now,
  question,
}: {
  now: Date;
  question: { status: "completed" | "failed" | "pending" | "running"; updatedAt: Date };
}): boolean {
  if (question.status === "pending" || question.status === "failed") {
    return true;
  }

  return question.status === "running" && question.updatedAt < getStaleGenerationBoundary(now);
}

type AnsweredQuestion = Pick<
  LessonQuestion,
  | "contextKind"
  | "contextSnapshot"
  | "createdAt"
  | "goalId"
  | "id"
  | "libraryStepId"
  | "suggestion"
  | "threadId"
>;

/**
 * Shared answers go only to a first-turn screen suggestion from a learner whose answer isn't
 * personal, on a screen whose audience the answer is written for.
 */
async function readAnswerInputs({
  question,
  transaction,
  userId,
}: {
  question: AnsweredQuestion;
  transaction: TransactionClient;
  userId: string;
}) {
  const priorTurns = await getPriorTurns({ question, transaction });
  const contextSnapshot = parseLessonQuestionContextSnapshot(question.contextSnapshot);

  const [tutor, audience] = await Promise.all([
    getTutorNeeds({
      client: transaction,
      task: contextSnapshot.scope.kind === "plan" ? "goal" : "lesson",
      userId,
    }),
    decideTutorAudience({ question, transaction }),
  ]);

  const sharedKey =
    tutor.personal || audience.private
      ? null
      : getSharedAnswerKey({ hasPriorTurns: priorTurns.length > 0, question });

  const shared = sharedKey
    ? await transaction.tutorSharedAnswer.findUnique({ where: { stepSuggestion: sharedKey } })
    : null;

  return { audience, contextSnapshot, priorTurns, shared, sharedKey, tutor };
}

/** The learner's open audience switch rides along: the shared answer itself stays the same. */
function getSharedAnswerData({
  shared,
  switchId,
}: {
  shared: TutorSharedAnswer;
  switchId: string | null;
}) {
  return {
    ...(switchId && { planChangeId: switchId }),
    answer: shared.answer,
    finishReason: null,
    generatedAt: shared.generatedAt,
    generationRevision: { increment: 1 },
    model: shared.model,
    promptVersion: shared.promptVersion,
    provider: null,
    requestedModel: null,
    runId: shared.runId,
    sharedAnswerId: shared.id,
    status: "completed" as const,
  };
}

/**
 * Completes a question just asked with the shared answer the answer claim would serve it, in the
 * write that saves it, so it uses no allowance and nothing the learner changes later can fail it.
 * Null when it has none.
 */
export async function completeFromSharedAnswer({
  question,
  transaction,
  userId,
}: {
  question: AnsweredQuestion;
  transaction: TransactionClient;
  userId: string;
}) {
  if (!getSharedAnswerKey({ hasPriorTurns: false, question })) {
    return null;
  }

  const { audience, shared } = await readAnswerInputs({ question, transaction, userId });

  return shared
    ? transaction.lessonQuestion.update({
        ...lessonQuestionResourceQuery,
        data: getSharedAnswerData({ shared, switchId: audience.switchId }),
        where: { id: question.id },
      })
    : null;
}

function getClaimWhere({
  now,
  question,
  userId,
}: {
  now: Date;
  question: { generationRevision: number; id: string };
  userId: string;
}) {
  return {
    OR: [
      { status: { in: ["pending" as const, "failed" as const] } },
      { status: "running" as const, updatedAt: { lt: getStaleGenerationBoundary(now) } },
    ],
    generationRevision: question.generationRevision,
    id: question.id,
    thread: { userId },
  };
}

/** A question charged when it was asked gets its message back, since no answer is written for it. */
async function completeWithSharedAnswer({
  shared,
  switchId,
  transaction,
  userId,
  where,
}: {
  shared: TutorSharedAnswer;
  switchId: string | null;
  transaction: TransactionClient;
  userId: string;
  where: ReturnType<typeof getClaimWhere>;
}) {
  const completed = await transaction.lessonQuestion.updateMany({
    data: getSharedAnswerData({ shared, switchId }),
    where,
  });

  if (completed.count === 0) {
    return { status: "conflict" as const };
  }

  const { id: targetId } = where;
  await refundUsageInTransaction({ kind: "tutorMessage", targetId, transaction, userId });

  return {
    answer: shared.answer,
    planChangeId: switchId,
    questionId: targetId,
    status: "shared" as const,
  };
}

export async function claimAnswerInTransaction({
  input,
  now,
  transaction,
  userId,
}: {
  input: { questionId: string };
  now: Date;
  transaction: TransactionClient;
  userId: string;
}) {
  const questionOwner = await transaction.lessonQuestion.findFirst({
    omit: lessonQuestionResourceOmit,
    where: { id: input.questionId, thread: { userId } },
  });

  if (!questionOwner) {
    return { status: "notFound" as const };
  }

  await lockLessonQuestionThread({ threadId: questionOwner.threadId, transaction });

  const question = await transaction.lessonQuestion.findUniqueOrThrow({
    where: { id: questionOwner.id },
  });

  if (!isQuestionClaimable({ now, question })) {
    return { status: "conflict" as const };
  }

  if (await hasBlockingQuestion({ question, transaction })) {
    return { status: "conflict" as const };
  }

  const { audience, contextSnapshot, priorTurns, shared, sharedKey, tutor } =
    await readAnswerInputs({ question, transaction, userId });

  const { addressForm, needs: learnerNeeds } = tutor;
  const claimWhere = getClaimWhere({ now, question, userId });

  if (shared) {
    return completeWithSharedAnswer({
      shared,
      switchId: audience.switchId,
      transaction,
      userId,
      where: claimWhere,
    });
  }

  const shareAnswer = sharedKey !== null;

  const claimed = await transaction.lessonQuestion.updateMany({
    data: {
      answer: null,
      finishReason: null,
      generatedAt: null,
      generationRevision: { increment: 1 },
      model: null,
      promptVersion: null,
      provider: null,
      requestedModel: getTutorModel({ contextSnapshot, shareAnswer }),
      runId: null,
      status: "running",
    },
    where: claimWhere,
  });

  if (claimed.count === 0) {
    return { status: "conflict" as const };
  }

  return {
    claim: {
      addressForm: shareAnswer ? undefined : (addressForm ?? undefined),
      contextSnapshot,
      goalId: question.goalId,
      learnerNeeds,
      practitioner: audience.practitioner,
      priorTurns,
      question: question.question,
      questionId: question.id,
      revision: question.generationRevision + 1,
      shareAnswer,
    },
    status: "ready" as const,
  };
}
