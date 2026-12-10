import "server-only";
import {
  type LessonQuestionGetPayload,
  type LessonQuestionThreadGetPayload,
  prisma,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { changeGoalSelect, toPlanChangeView } from "../../plans/_utils/plan-change-view";
import { WRITTEN_CADENCES } from "../../plans/path/plan-state";
import { getLessonsBetweenEssays } from "../../sets/_utils/due-long-task";
import { readAnswerStatus } from "../answer-status";
import {
  type LessonQuestionContextSummary,
  type LessonQuestionResource,
  type LessonQuestionThreadResource,
} from "../contract";
import { type TutorToolOffer, tutorToolOfferSchema } from "../tutor-tool-offer-contract";
import { findAboutCheckedAnswer } from "./about-checked-answer";

export const lessonQuestionResourceOmit = { contextSnapshot: true } as const;

export const lessonQuestionResourceQuery = {
  include: {
    planChange: {
      include: { plan: { select: { goal: { select: changeGoalSelect }, version: true } } },
    },
  },
  omit: lessonQuestionResourceOmit,
} as const;

export type LessonQuestionResourceSource = LessonQuestionGetPayload<{
  omit: typeof lessonQuestionResourceOmit;
}> &
  Partial<Pick<LessonQuestionGetPayload<typeof lessonQuestionResourceQuery>, "planChange">>;

type ThreadWithQuestions = LessonQuestionThreadGetPayload<{
  include: { questions: typeof lessonQuestionResourceQuery };
}>;

function getContextSummary(question: LessonQuestionResourceSource): LessonQuestionContextSummary {
  const kind = question.contextKind;

  if (kind !== "step" && kind !== "answer") {
    return kind === "item" ? { answered: false, kind } : { kind };
  }

  if (!question.stepNumber) {
    throw new Error("Step-scoped lesson question is missing its immutable step number");
  }

  return { kind, stepId: question.libraryStepId, stepNumber: question.stepNumber };
}

/**
 * Saved offers keep the shape they were offered in. Country offers from before lessons followed the
 * country's variety carry `lessonVariety`, and essay offers from before essays came between lesson
 * sets carry `access` and no `lessonsBetween`.
 */
function toCurrentOffer(value: unknown): unknown {
  if (!isJsonObject(value)) {
    return value;
  }

  if (value.kind === "essay") {
    const { access: _retired, ...offer } = value;
    const cadence = WRITTEN_CADENCES.find((option) => option === offer.cadence);
    return cadence ? { ...offer, lessonsBetween: getLessonsBetweenEssays(cadence) } : offer;
  }

  const { lessonVariety: _retired, ...offer } = value;
  return offer;
}

function readToolOffer(value: unknown): TutorToolOffer | null {
  const parsed = tutorToolOfferSchema.safeParse(toCurrentOffer(value));
  return parsed.success ? parsed.data : null;
}

export async function findQuestionPlanChange(
  questionId: string,
): Promise<LessonQuestionResource["planChange"]> {
  const question = await prisma.lessonQuestion.findUnique({
    ...lessonQuestionResourceQuery,
    where: { id: questionId },
  });

  if (!question) {
    return null;
  }

  const resource = await toLessonQuestionResource(question);
  return resource.planChange;
}

export async function toLessonQuestionResource(
  question: LessonQuestionResourceSource,
): Promise<LessonQuestionResource> {
  const { planChange } = question;

  return {
    answer: question.answer,
    context: getContextSummary(question),
    createdAt: question.createdAt.toISOString(),
    id: question.id,
    planChange: planChange
      ? toPlanChangeView({
          change: planChange,
          goal: planChange.plan.goal,
          planVersion: planChange.plan.version,
        })
      : null,
    question: question.question,
    status: readAnswerStatus({ now: new Date(), question }),
    toolOffer: readToolOffer(question.toolOffer),
    updatedAt: question.updatedAt.toISOString(),
  };
}

export async function toLessonQuestionThreadResource({
  hasMore,
  nextCursor,
  thread,
}: {
  hasMore: boolean;
  nextCursor: string | null;
  thread: ThreadWithQuestions;
}): Promise<LessonQuestionThreadResource> {
  return {
    hasMore,
    id: thread.id,
    lessonId: thread.libraryLessonId,
    nextCursor,
    questions: await Promise.all(
      thread.questions.map((question) => toLessonQuestionResource(question)),
    ),
  };
}

export async function markItemTurnsAnswered<Question extends LessonQuestionResource>({
  questions,
}: {
  questions: Question[];
}): Promise<Question[]> {
  const aboutAnswer = await findAboutCheckedAnswer({
    questionIds: questions
      .filter((question) => question.context.kind === "item")
      .map((question) => question.id),
  });

  return questions.map((question) =>
    question.context.kind === "item"
      ? { ...question, context: { answered: aboutAnswer.has(question.id), kind: "item" } }
      : question,
  );
}

export async function markItemTurnAnswered<Question extends LessonQuestionResource>({
  question,
}: {
  question: Question;
}): Promise<Question> {
  const [marked] = await markItemTurnsAnswered({ questions: [question] });
  return marked ?? question;
}
