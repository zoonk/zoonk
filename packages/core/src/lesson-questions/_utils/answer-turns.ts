import { type LessonQuestionPriorTurn } from "@zoonk/ai/tasks/lessons/lesson-question";
import "server-only";
import { type Filter, type LessonQuestion, type TransactionClient, desc, sameAs } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { blockingQuestionWhere } from "../answer-status";
import { aboutCheckedAnswerWhere, findAboutCheckedAnswer } from "./about-checked-answer";
import { getQuestionMistakeId, mistakeQuestionWhere } from "./mistake-scope";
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
    libraryStepId: sameAs(question.libraryStepId),
  } satisfies Filter<"lessonQuestions">;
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

  const questions = await transaction.query.lessonQuestions.findMany({
    columns: { answer: true, question: true },
    limit: MAX_PRIOR_TURNS,
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: {
      OR: [
        { createdAt: { lt: createdAt } },
        { createdAt: { eq: createdAt }, id: { lt: question.id } },
      ],
      answer: { isNotNull: true },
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
  const other = await transaction.query.lessonQuestions.findFirst({
    columns: { id: true },
    where: {
      ...sameStepWhere(question),
      ...blockingQuestionWhere({ now, question }),
      id: { ne: question.id },
      threadId: question.threadId,
    },
  });

  return Boolean(other);
}
