import "server-only";
import { type DrawnForm } from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import { type TransactionClient, prisma } from "@zoonk/db";
import { z } from "zod";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { exploreActivitySchema } from "../../library/activities/activity-templates";
import { isDrawnForm } from "./figure-template";

export type FigureStart = { status: "drawing" | "ready" };

const savedFigure = z.object({
  explore: exploreActivitySchema,
  provenance: z.object({
    generatedAt: z.string(),
    model: z.string(),
    promptVersion: z.string(),
    runId: z.string(),
  }),
});

async function readSharedFigure(
  tx: TransactionClient,
  { form, stepId }: { form: string; stepId: string },
) {
  const row = await tx.stepPresentation.findFirst({
    select: { content: true },
    where: { key: form, step: { lesson: { visibility: "public" } }, stepId },
  });

  const saved = savedFigure.safeParse(row?.content).data;

  return saved
    ? {
        content: saved.explore,
        ...saved.provenance,
        generatedAt: new Date(saved.provenance.generatedAt),
      }
    : null;
}

export async function sharedFigureTarget(figureId: string) {
  const figure = await prisma.tutorFigure.findFirst({
    select: {
      form: true,
      question: { select: { goalId: true } },
      step: { select: { id: true, lessonId: true } },
      userId: true,
    },
    where: {
      brief: null,
      id: figureId,
      status: "drawing",
      step: { lesson: { visibility: "public" } },
    },
  });

  if (!figure?.step || !figure.question.goalId || !isDrawnForm(figure.form)) {
    return null;
  }

  return {
    figureId,
    goalId: figure.question.goalId,
    key: figure.form,
    lessonId: figure.step.lessonId,
    stepId: figure.step.id,
    userId: figure.userId,
  };
}

export async function copySharedFigure(figureId: string) {
  const target = await sharedFigureTarget(figureId);

  if (!target) {
    return;
  }

  const saved = await readSharedFigure(prisma, { form: target.key, stepId: target.stepId });

  await prisma.tutorFigure.updateMany({
    data: saved ? { ...saved, status: "ready" } : { status: "failed" },
    where: { id: figureId, status: "drawing" },
  });
}

/**
 * Starts the one drawing a question's answer carries, in the write that decided it. A screen drawn
 * again in a form someone already got is copied, since only Library text went into it.
 */
export async function startTutorFigure(
  tx: TransactionClient,
  {
    brief,
    form,
    questionId,
    stepId,
    userId,
  }: {
    brief: string | null;
    form: DrawnForm;
    questionId: string;
    stepId: string | null;
    userId: string;
  },
): Promise<FigureStart | null> {
  const existing = await tx.tutorFigure.findUnique({ where: { questionId } });

  if (existing) {
    return null;
  }

  const drawn = brief === null && stepId ? await readSharedFigure(tx, { form, stepId }) : null;

  if (drawn) {
    await tx.tutorFigure.create({
      data: { ...drawn, form, questionId, status: "ready", stepId, userId },
    });

    return { status: "ready" };
  }

  const figure = await tx.tutorFigure.create({ data: { brief, form, questionId, stepId, userId } });

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { figureId: figure.id }, kind: "drawTutorFigure" }],
    userId,
  });

  return { status: "drawing" };
}
