import { type LessonQuestionPriorTurn } from "@zoonk/ai/tasks/lessons/lesson-question";
import "server-only";
import { type Filter, type LessonQuestion, type TransactionClient, and, not, or } from "@zoonk/db";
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

function sameStepWhere(question: {
  contextSnapshot: unknown;
  libraryStepId: string | null;
}): Filter<"LessonQuestion"> {
  return (row, tools) =>
    and(
      row.libraryStepId.eq(question.libraryStepId),
      mistakeQuestionWhere(getQuestionMistakeId(question.contextSnapshot))(row, tools),
    );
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

  const questions = await transaction.orm.public.LessonQuestion.where({
    status: "completed",
    threadId: question.threadId,
  })
    .where(sameStepWhere(question))
    .where(questionsOf(learner))
    .where((row) =>
      and(
        or(row.createdAt.lt(createdAt), and(row.createdAt.eq(createdAt), row.id.lt(question.id))),
        row.answer.isNotNull(),
      ),
    )
    .with(
      (rows) =>
        !aboutAnswer.has(question.id) &&
        rows.where((row, tools) => not(aboutCheckedAnswerWhere(row, tools))),
    )
    .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
    .limit(MAX_PRIOR_TURNS)
    .select("answer", "question")
    .all();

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
  const other = await transaction.orm.public.LessonQuestion.where(sameStepWhere(question))
    .where(blockingQuestionWhere({ now, question }))
    .where((row) => and(row.id.neq(question.id), row.threadId.eq(question.threadId)))
    .select("id")
    .first();

  return Boolean(other);
}
