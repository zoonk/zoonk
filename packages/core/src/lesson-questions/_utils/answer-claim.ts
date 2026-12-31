import "server-only";
import {
  type Filter,
  type LessonQuestion,
  type TransactionClient,
  type TutorSharedAnswer,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { refundUsageInTransaction } from "../../entitlements/_utils/refund-usage-in-transaction";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { abandonedAnswerWhere, isAnswerAbandoned } from "../answer-status";
import { getPriorTurns, hasBlockingQuestion } from "./answer-turns";
import { parseLessonQuestionContextSnapshot } from "./context-snapshot-schema";
import { lessonQuestionResourceColumns, lessonQuestionResourceQuery } from "./question-resource";
import { questionsOf } from "./questions-of";
import { getSharedAnswerKey } from "./shared-answers";
import { lockLessonQuestionThread } from "./thread-lock";
import { decideTutorAudience } from "./tutor-audience";
import { getTutorModel } from "./tutor-model";
import { getTutorNeeds } from "./tutor-needs";

const NEXT_REVISION = sql`${tables.lessonQuestions.generationRevision} + 1`;

function isQuestionClaimable({
  now,
  question,
}: {
  now: Date;
  question: Pick<LessonQuestion, "status" | "updatedAt">;
}): boolean {
  return (
    question.status === "pending" ||
    question.status === "failed" ||
    isAnswerAbandoned({ now, question })
  );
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

async function readAnswerInputs({
  learner,
  question,
  transaction,
}: {
  learner: LearnerScope;
  question: AnsweredQuestion;
  transaction: TransactionClient;
}) {
  const priorTurns = await getPriorTurns({ learner, question, transaction });
  const contextSnapshot = parseLessonQuestionContextSnapshot(question.contextSnapshot);

  const [tutor, audience] = await Promise.all([
    getTutorNeeds({ client: transaction, goalId: question.goalId, learner }),
    decideTutorAudience({ question, transaction }),
  ]);

  const sharedKey =
    tutor.personal || audience.private
      ? null
      : getSharedAnswerKey({ hasPriorTurns: priorTurns.length > 0, question });

  const shared = sharedKey
    ? await transaction.query.tutorSharedAnswers.findFirst({ where: { ...sharedKey } })
    : null;

  return { audience, contextSnapshot, priorTurns, shared, sharedKey, tutor };
}

function getSharedAnswerData(shared: TutorSharedAnswer) {
  return {
    answer: shared.answer,
    finishReason: null,
    generatedAt: shared.generatedAt,
    generationRevision: NEXT_REVISION,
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
  learner,
  question,
  transaction,
}: {
  learner: LearnerScope;
  question: AnsweredQuestion;
  transaction: TransactionClient;
}) {
  if (!getSharedAnswerKey({ hasPriorTurns: false, question })) {
    return null;
  }

  const { shared } = await readAnswerInputs({ learner, question, transaction });

  if (!shared) {
    return null;
  }

  await transaction
    .update(tables.lessonQuestions)
    .set(getSharedAnswerData(shared))
    .where(eq(tables.lessonQuestions.id, question.id));

  return foundRow(
    await transaction.query.lessonQuestions.findFirst({
      ...lessonQuestionResourceQuery,
      where: { id: question.id },
    }),
  );
}

function getClaimWhere({
  now,
  learner,
  question,
}: {
  now: Date;
  learner: LearnerScope;
  question: { generationRevision: number; id: string };
}) {
  return {
    OR: [{ status: { in: ["pending", "failed"] } }, abandonedAnswerWhere(now)],
    generationRevision: question.generationRevision,
    id: question.id,
    ...questionsOf(learner),
  } satisfies Filter<"lessonQuestions">;
}

/** A question charged when it was asked gets its message back, since no answer is written for it. */
async function completeWithSharedAnswer({
  shared,
  transaction,
  userId,
  where,
}: {
  shared: TutorSharedAnswer;
  transaction: TransactionClient;
  userId: string;
  where: ReturnType<typeof getClaimWhere>;
}) {
  const completed = await transaction
    .update(tables.lessonQuestions)
    .set(getSharedAnswerData(shared))
    .where(matching.lessonQuestions(where));

  if ((completed.rowCount ?? 0) === 0) {
    return { status: "conflict" as const };
  }

  const { id: targetId } = where;

  if (where.generationRevision === 0) {
    await refundUsageInTransaction({ kind: "tutorMessage", targetId, transaction, userId });
  }

  return { answer: shared.answer, questionId: targetId, status: "shared" as const };
}

export async function claimAnswerInTransaction({
  input,
  learner,
  now,
  transaction,
}: {
  input: { questionId: string };
  learner: LearnerScope;
  now: Date;
  transaction: TransactionClient;
}) {
  const { userId } = learner;

  const questionOwner = await transaction.query.lessonQuestions.findFirst({
    columns: lessonQuestionResourceColumns,
    where: { id: input.questionId, ...questionsOf(learner) },
  });

  if (!questionOwner) {
    return { status: "notFound" as const };
  }

  await lockLessonQuestionThread({ threadId: questionOwner.threadId, transaction });

  const question = foundRow(
    await transaction.query.lessonQuestions.findFirst({ where: { id: questionOwner.id } }),
  );

  if (!isQuestionClaimable({ now, question })) {
    return { status: "conflict" as const };
  }

  if (await hasBlockingQuestion({ now, question, transaction })) {
    return { status: "conflict" as const };
  }

  const { audience, contextSnapshot, priorTurns, shared, sharedKey, tutor } =
    await readAnswerInputs({ learner, question, transaction });

  const { addressForm, needs: learnerNeeds } = tutor;
  const claimWhere = getClaimWhere({ learner, now, question });

  if (shared) {
    return completeWithSharedAnswer({ shared, transaction, userId, where: claimWhere });
  }

  const shareAnswer = sharedKey !== null;

  const claimed = await transaction
    .update(tables.lessonQuestions)
    .set({
      answer: null,
      finishReason: null,
      generatedAt: null,
      generationRevision: NEXT_REVISION,
      model: null,
      promptVersion: null,
      provider: null,
      requestedModel: getTutorModel({ contextSnapshot, shareAnswer }),
      runId: null,
      status: "running",
    })
    .where(matching.lessonQuestions(claimWhere));

  if ((claimed.rowCount ?? 0) === 0) {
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
      suggestion: question.suggestion,
    },
    status: "ready" as const,
  };
}
