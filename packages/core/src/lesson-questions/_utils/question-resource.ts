import "server-only";
import {
  type Goal,
  type LessonQuestion,
  type LessonQuestionThread,
  type PlanChange,
  type TeachingChange,
  type TutorFigure,
  prisma,
  related,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { readEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { getAllowance } from "../../entitlements/get-allowance";
import { getAnytimeMockAccess } from "../../exams/mocks/_utils/anytime-mock-access";
import { loadCallLengths } from "../../language/conversations/_utils/practice-call";
import { CHANGE_GOAL_COLUMNS, toPlanChangeView } from "../../plans/_utils/plan-change-view";
import { WRITTEN_CADENCES } from "../../plans/path/plan-state";
import { getLessonsBetweenEssays } from "../../stops/_utils/due-long-task";
import { readAnswerStatus } from "../answer-status";
import {
  type LessonQuestionContextSummary,
  type LessonQuestionResource,
  type LessonQuestionThreadResource,
} from "../contract";
import { toTeachingChangeView, toTutorFigureView } from "../figures/teaching-change-view";
import { type TutorToolOffer, tutorToolOfferSchema } from "../tutor-tool-offer-contract";
import { findAboutCheckedAnswer } from "./about-checked-answer";
import { getStartGoalAccess } from "./start-goal-access";

/** A question without the snapshot of what it was asked about, a large column its readers don't show. */
const QUESTION_COLUMNS = [
  "answer",
  "contextKind",
  "createdAt",
  "generationRevision",
  "goalId",
  "id",
  "libraryStepId",
  "question",
  "requestFingerprint",
  "requestId",
  "status",
  "stepNumber",
  "suggestion",
  "threadId",
  "toolOffer",
  "updatedAt",
] as const satisfies readonly (keyof LessonQuestion)[];

/** What `toLessonQuestionResource` reads: `questions.with(withQuestionResource)`. */
export const withQuestionResource = prisma.orm.public.LessonQuestion.fragment((questions) =>
  questions
    .select(...QUESTION_COLUMNS)
    .include("planChange", (change) =>
      change.include("plan", (plan) =>
        plan.select("version").include("goal", (goal) => goal.select(...CHANGE_GOAL_COLUMNS)),
      ),
    )
    .include("teachingChange", (change) => change.include("figure")),
);

export type LessonQuestionResourceSource = Pick<
  LessonQuestion,
  (typeof QUESTION_COLUMNS)[number]
> & {
  planChange?:
    | (PlanChange & {
        plan: {
          goal: Pick<Goal, (typeof CHANGE_GOAL_COLUMNS)[number]> | null;
          version: number;
        } | null;
      })
    | null;
  teachingChange?: (TeachingChange & { figure: TutorFigure | null }) | null;
};

type ThreadWithQuestions = LessonQuestionThread & { questions: LessonQuestionResourceSource[] };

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

  if (value.kind === "mistakes") {
    const { open: _retired, ...offer } = value;
    return offer;
  }

  const { lessonVariety: _retired, ...offer } = value;
  return offer;
}

async function readToolOffer(value: unknown): Promise<TutorToolOffer | null> {
  const parsed = tutorToolOfferSchema.safeParse(toCurrentOffer(value));

  if (!parsed.success) {
    return null;
  }

  const offer = parsed.data;

  if (offer.kind === "startGoal") {
    return { ...offer, access: getStartGoalAccess(await getAllowance()) };
  }

  if (offer.kind === "mockExam") {
    return { ...offer, access: await getAnytimeMockAccess({ kind: "exam" }) };
  }

  if (offer.kind === "plus") {
    const viewer = await readEntitlementViewer();
    return { ...offer, subscribed: viewer?.tier === "plus" };
  }

  if (offer.kind === "conversationCall") {
    return { ...offer, call: { character: offer.call.character, ...(await loadCallLengths()) } };
  }

  return offer;
}

export async function toLessonQuestionResource(
  question: LessonQuestionResourceSource,
): Promise<LessonQuestionResource> {
  const { planChange } = question;
  const plan = planChange && related(planChange.plan);
  const figure = toTutorFigureView(question.teachingChange?.figure ?? null);

  return {
    answer: question.answer,
    context: getContextSummary(question),
    createdAt: question.createdAt.toISOString(),
    figure,
    id: question.id,
    planChange:
      planChange && plan
        ? toPlanChangeView({
            change: planChange,
            goal: related(plan.goal),
            planVersion: plan.version,
          })
        : null,
    question: question.question,
    status: readAnswerStatus({ now: new Date(), question }),
    teachingChange: question.teachingChange
      ? toTeachingChangeView({ change: question.teachingChange, figure })
      : null,
    toolOffer: await readToolOffer(question.toolOffer),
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
