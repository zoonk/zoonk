import { type LessonQuestionPriorTurn } from "@zoonk/ai/tasks/lessons/lesson-question";
import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { abandonedPlanRequestWhere } from "../answer-status";
import { aboutCheckedAnswerWhere, findAboutCheckedAnswer } from "./about-checked-answer";
import { getQuestionMistakeId, mistakeQuestionWhere } from "./mistake-scope";
import { lessonQuestionResourceOmit } from "./question-resource";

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
  question,
  transaction,
}: {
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
  question: {
    contextSnapshot: unknown;
    createdAt: Date;
    id: string;
    libraryStepId: string | null;
    threadId: string;
  };
  transaction: TransactionClient;
}) {
  const [earlierUnfinishedQuestion, otherRunningQuestion] = await Promise.all([
    transaction.lessonQuestion.findFirst({
      omit: lessonQuestionResourceOmit,
      where: {
        NOT: abandonedPlanRequestWhere(now),
        OR: [
          { createdAt: { lt: question.createdAt } },
          { createdAt: question.createdAt, id: { lt: question.id } },
        ],
        status: { not: "completed" },
        ...sameStepWhere(question),
        threadId: question.threadId,
      },
    }),
    transaction.lessonQuestion.findFirst({
      omit: lessonQuestionResourceOmit,
      where: {
        id: { not: question.id },
        status: "running",
        ...sameStepWhere(question),
        threadId: question.threadId,
      },
    }),
  ]);

  return Boolean(earlierUnfinishedQuestion || otherRunningQuestion);
}
