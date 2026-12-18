import "server-only";
import { type DrawnForm } from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import { type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";

export type FigureStart = { status: "drawing" | "ready" };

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

  const drawn =
    brief === null && stepId
      ? await tx.tutorFigure.findFirst({
          orderBy: { createdAt: "desc" },
          where: {
            brief: null,
            form,
            status: "ready",
            step: { lesson: { visibility: "public" } },
            stepId,
          },
        })
      : null;

  if (drawn?.content) {
    await tx.tutorFigure.create({
      data: {
        content: drawn.content,
        form,
        generatedAt: drawn.generatedAt,
        model: drawn.model,
        promptVersion: drawn.promptVersion,
        questionId,
        runId: drawn.runId,
        status: "ready",
        stepId,
        userId,
      },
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
