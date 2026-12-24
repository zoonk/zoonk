import "server-only";
import {
  type Filter,
  type LessonQuestion,
  type TransactionClient,
  type TutorSharedAnswer,
  and,
  found,
  or,
} from "@zoonk/db";
import { refundUsageInTransaction } from "../../entitlements/_utils/refund-usage-in-transaction";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { abandonedAnswerWhere, isAnswerAbandoned } from "../answer-status";
import { getPriorTurns, hasBlockingQuestion } from "./answer-turns";
import { parseLessonQuestionContextSnapshot } from "./context-snapshot-schema";
import { withQuestionResource } from "./question-resource";
import { questionsOf } from "./questions-of";
import { getSharedAnswerKey } from "./shared-answers";
import { lockLessonQuestionThread } from "./thread-lock";
import { decideTutorAudience } from "./tutor-audience";
import { getTutorModel } from "./tutor-model";
import { getTutorNeeds } from "./tutor-needs";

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
    ? await transaction.orm.public.TutorSharedAnswer.where(sharedKey).first()
    : null;

  return { audience, contextSnapshot, priorTurns, shared, sharedKey, tutor };
}

function getSharedAnswerData(shared: TutorSharedAnswer) {
  return {
    answer: shared.answer,
    finishReason: null,
    generatedAt: shared.generatedAt,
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

  return shared
    ? found(
        transaction.orm.public.LessonQuestion.with(withQuestionResource)
          .where({ id: question.id })
          .updateAll((row, { fns }) => ({
            ...getSharedAnswerData(shared),
            generationRevision: fns.add(row.generationRevision, 1),
          })),
      )
    : null;
}

type ClaimedQuestion = Pick<LessonQuestion, "generationRevision" | "id">;

function getClaimWhere({
  now,
  learner,
  question,
}: {
  now: Date;
  learner: LearnerScope;
  question: ClaimedQuestion;
}): Filter<"LessonQuestion"> {
  return (row, tools) =>
    and(
      row.id.eq(question.id),
      row.generationRevision.eq(question.generationRevision),
      or(row.status.in(["pending", "failed"]), abandonedAnswerWhere(now)(row, tools)),
      questionsOf(learner)(row, tools),
    );
}

/** A question charged when it was asked gets its message back, since no answer is written for it. */
async function completeWithSharedAnswer({
  question,
  shared,
  transaction,
  userId,
  where,
}: {
  question: ClaimedQuestion;
  shared: TutorSharedAnswer;
  transaction: TransactionClient;
  userId: string;
  where: Filter<"LessonQuestion">;
}) {
  const completed = await transaction.orm.public.LessonQuestion.where(where).updateAndCount(
    (row, { fns }) => ({
      ...getSharedAnswerData(shared),
      generationRevision: fns.add(row.generationRevision, 1),
    }),
  );

  if (completed === 0) {
    return { status: "conflict" as const };
  }

  const { id: targetId } = question;

  if (question.generationRevision === 0) {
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

  const questionOwner = await transaction.orm.public.LessonQuestion.where({ id: input.questionId })
    .where(questionsOf(learner))
    .select("id", "threadId")
    .first();

  if (!questionOwner) {
    return { status: "notFound" as const };
  }

  await lockLessonQuestionThread({ threadId: questionOwner.threadId, transaction });

  const question = await transaction.orm.public.LessonQuestion.where({
    id: questionOwner.id,
  }).firstOrThrow();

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
    return completeWithSharedAnswer({ question, shared, transaction, userId, where: claimWhere });
  }

  const shareAnswer = sharedKey !== null;

  const claimed = await transaction.orm.public.LessonQuestion.where(claimWhere).updateAndCount(
    (current, { fns }) => ({
      answer: null,
      finishReason: null,
      generatedAt: null,
      generationRevision: fns.add(current.generationRevision, 1),
      model: null,
      promptVersion: null,
      provider: null,
      requestedModel: getTutorModel({ contextSnapshot, shareAnswer }),
      runId: null,
      status: "running",
    }),
  );

  if (claimed === 0) {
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
