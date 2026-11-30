import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { toIsoDate } from "../planner/plan-calendar";
import { parsePlanSettings } from "../planner/plan-state";
import { readLessonRedos } from "./lesson-redos";

/** The caller holds the learner's plan locks before taking the block lock. */
export async function settleLessonRedo(
  tx: TransactionClient,
  {
    blockId,
    goalId,
    lessonId,
    localDate,
    redoId,
    userId,
  }: {
    blockId: string;
    goalId: string;
    lessonId: string;
    localDate: Date;
    redoId: string;
    userId: string;
  },
): Promise<void> {
  const plan = await tx.plan.findUnique({
    select: { id: true, settings: true },
    where: { goal: { userId }, goalId },
  });

  if (!plan) {
    return;
  }

  const settings = parsePlanSettings(plan.settings);
  const redos = readLessonRedos(settings);
  const completedOn = toIsoDate(localDate);

  const match = redos.find(
    (redo) =>
      redo.id === redoId &&
      redo.lessonId === lessonId &&
      redo.status === "pending" &&
      redo.from <= completedOn,
  );

  if (!match) {
    return;
  }

  await tx.plan.update({
    data: {
      settings: {
        ...settings,
        lessonRedos: redos.map((redo) => {
          const { scheduledFor: _reserved, ...completed } = redo;

          return redo.id === match.id
            ? { ...completed, completedOn, status: "done" as const }
            : redo;
        }),
      },
    },
    where: { id: plan.id },
  });

  await tx.studySessionBlock.updateMany({
    data: { status: "skipped" },
    where: {
      id: { not: blockId },
      lessonId,
      payload: { equals: redoId, path: ["lessonRedoId"] },
      session: { goalId, userId },
      status: { in: ["pending", "active"] },
    },
  });
}
