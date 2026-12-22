import { type LessonQuestionPriorTurn } from "@zoonk/ai/tasks/lessons/lesson-question";
import "server-only";
import { type LessonQuestion, type TransactionClient } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { blockingQuestionWhere } from "../answer-status";
import { aboutCheckedAnswerWhere, findAboutCheckedAnswer } from "./about-checked-answer";
import { getQuestionMistakeId, mistakeQuestionWhere } from "./mistake-scope";
import { lessonQuestionResourceOmit } from "./question-resource";
import { questionsOf } from "./questions-of";

const MAX_PRIOR_TURNS = 12;

function toPriorTurns(
  questions: { answer: string | null; question: string }[],
): LessonQuestionPriorTurn[] {
  return questions
    .toReversed()
    .flatMap((question) =>
      question.answer ? [{ answer: question.answer, question: question.question }] : [],
    );
}

function sameStepWhere(question: { contextSnapshot: unknown; libraryStepId: string | null }) {
  return {
    ...mistakeQuestionWhere(getQuestionMistakeId(question.contextSnapshot)),
    libraryStepId: question.libraryStepId,
  };
}

/** Exclude earlier checked-answer turns while giving hints; restore them only after the question is checked again. */
export async function getPriorTurns({
  learner,
  question,
  transaction,
}: {
  learner: LearnerScope;
  question: {
    contextSnapshot: unknown;
    createdAt: Date;
    id: string;
    libraryStepId: string | null;
    threadId: string;
  };
  transaction: TransactionClient;
}) {
  const { createdAt } = question;

  const aboutAnswer = await findAboutCheckedAnswer({
    client: transaction,
    questionIds: [question.id],
  });

  const questions = await transaction.lessonQuestion.findMany({
    omit: lessonQuestionResourceOmit,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAX_PRIOR_TURNS,
    where: {
      OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: question.id } }],
      answer: { not: null },
      status: "completed",
      ...sameStepWhere(question),
      ...(aboutAnswer.has(question.id) ? {} : { NOT: aboutCheckedAnswerWhere }),
      ...questionsOf(learner),
      threadId: question.threadId,
    },
  });

  return toPriorTurns(questions);
}

export async function hasBlockingQuestion({
  now,
  question,
  transaction,
}: {
  now: Date;
  question: LessonQuestion;
  transaction: TransactionClient;
}) {
  const other = await transaction.lessonQuestion.findFirst({
    select: { id: true },
    where: {
      ...sameStepWhere(question),
      ...blockingQuestionWhere({ now, question }),
      id: { not: question.id },
      threadId: question.threadId,
    },
  });

  return Boolean(other);
}
