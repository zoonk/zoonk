import "server-only";
import { type LensForm } from "@zoonk/ai/tasks/profile/lens-catalog";
import {
  type DrawnForm,
  type GoalTutorDrawResult,
  type GoalTutorTeachingRequest,
  type GoalTutorTeachingResult,
  type UnmetRequestKind,
} from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { sayingsReaching } from "../../profile/lens/load-goal-lens";
import { MAX_SAYING_LENGTH } from "../../profile/sayings/saying-contract";
import { getSession } from "../../users/get-session";
import { findAnsweringQuestion } from "../_utils/answering-question";
import { type TeachingChangeView, type TutorFigureView } from "../teaching-change-contract";
import { findDrawnForm } from "./figure-template";
import { toTeachingChangeView, toTutorFigureView } from "./teaching-change-view";
import { startTutorFigure } from "./tutor-figures";

const TRAILING_STOPS = /[\s.!?…]+$/u;

/**
 * The learner's own sentence, cut from their message as they wrote it: the buddy only points at
 * it, so a reworded sentence is never kept as theirs.
 */
export function findQuotedSentence({
  message,
  sentence,
}: {
  message: string;
  sentence: string;
}): string | null {
  const wanted = sentence.trim().replace(TRAILING_STOPS, "").toLowerCase();

  if (!wanted || wanted.length > MAX_SAYING_LENGTH) {
    return null;
  }

  const at = message.toLowerCase().indexOf(wanted);
  return at === -1 ? null : message.slice(at, at + wanted.length);
}

async function findAnswering({ questionId, revision }: { questionId: string; revision: number }) {
  const session = await getSession();

  if (!session || !isUuid(questionId)) {
    return null;
  }

  const userId = session.user.id;
  const answering = await findAnsweringQuestion({ questionId, revision, userId });
  return answering ? { ...answering, userId } : null;
}

export type TeachingProposal = {
  change: TeachingChangeView | null;
  figure: TutorFigureView | null;
  result: GoalTutorTeachingResult;
};

async function readCard({ questionId }: { questionId: string }) {
  const question = await prisma.lessonQuestion.findUnique({
    select: { figure: true, planChangeId: true, teachingChange: true },
    where: { id: questionId },
  });

  const figure = toTutorFigureView(question?.figure ?? null);

  const change = question?.teachingChange
    ? toTeachingChangeView({
        change: question.teachingChange,
        figure,
        hasPlanChange: question.planChangeId !== null,
      })
    : null;

  return { change, figure };
}

/**
 * Only the claimed answer may propose a teaching change for its saved goal, never applying it: the
 * learner's tap does. On a lesson screen it starts that screen's drawing in the first form the app
 * can draw.
 */
export async function proposeTeachingChange({
  questionId,
  revision,
  teaching,
}: {
  questionId: string;
  revision: number;
  teaching: GoalTutorTeachingRequest;
}): Promise<TeachingProposal> {
  const notPossible = { change: null, figure: null, result: { status: "notPossible" as const } };
  const answering = await findAnswering({ questionId, revision });

  if (!answering) {
    return notPossible;
  }

  const { goal, question, userId } = answering;
  const text = findQuotedSentence({ message: question.question, sentence: teaching.sentence });

  if (!text) {
    return { ...notPossible, result: { status: "notQuoted" } };
  }

  const said = await prisma.learnerSaying.findFirst({
    select: { id: true },
    where: {
      ...sayingsReaching({ goalId: goal.id, userId }),
      text: { equals: text, mode: "insensitive" },
    },
  });

  if (said) {
    return { ...notPossible, result: { status: "alreadySaid" } };
  }

  const forms: LensForm[] = [...new Set(teaching.forms)];
  const drawnForm = question.libraryStepId ? findDrawnForm(forms) : null;

  const start = await writeLearnerChange({ userId }, async (tx) => {
    const created = await tx.teachingChange.createMany({
      data: [{ forms, goalId: goal.id, questionId, text, userId }],
      skipDuplicates: true,
    });

    if (created.count === 0 || !drawnForm) {
      return null;
    }

    return startTutorFigure(tx, {
      brief: null,
      form: drawnForm,
      questionId,
      stepId: question.libraryStepId,
      userId,
    });
  });

  const card = await readCard({ questionId });

  return {
    ...card,
    result: {
      drawing: start !== null,
      reach: start ? ["screen", "lessons"] : ["lessons"],
      status: "proposed",
    },
  };
}

/** A drawing the answer carries on its own, from the buddy's words about what to draw. */
export async function drawAnswerFigure({
  form,
  questionId,
  revision,
  what,
}: {
  form: DrawnForm;
  questionId: string;
  revision: number;
  what: string;
}): Promise<{ figure: TutorFigureView | null; result: GoalTutorDrawResult }> {
  const answering = await findAnswering({ questionId, revision });

  if (!answering) {
    return { figure: null, result: { reason: "error", status: "unavailable" } };
  }

  const { question, userId } = answering;

  const start = await writeLearnerChange({ userId }, (tx) =>
    startTutorFigure(tx, { brief: what, form, questionId, stepId: question.libraryStepId, userId }),
  );

  if (!start) {
    return { figure: null, result: { reason: "onePerMessage", status: "unavailable" } };
  }

  const { figure } = await readCard({ questionId });
  return { figure, result: { status: "drawing" } };
}

/** Counts a request nothing in the app can make true, by kind, with none of its words. */
export async function countUnmetRequest(kind: UnmetRequestKind): Promise<void> {
  await prisma.buddyRequestDemand.upsert({
    create: { kind, requests: 1 },
    update: { requests: { increment: 1 } },
    where: { kind },
  });
}
