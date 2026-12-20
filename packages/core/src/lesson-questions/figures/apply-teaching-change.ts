import "server-only";
import { type TeachingChange, type TransactionClient } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { hasSayingRoom, writeSaying } from "../../profile/sayings/_utils/saying-writes";
import { oweLessonFigures } from "./claim-figures";

export async function applyTeachingChange({
  change: { goalId, id: changeId, questionId, sayingId, text, userId },
  stepId,
  previewStepId,
  tx,
}: {
  change: TeachingChange;
  stepId: string;
  previewStepId?: string;
  tx: TransactionClient;
}) {
  const step = await tx.step.findFirst({
    select: { lessonId: true },
    where: {
      ...CURRENT_STEPS,
      id: stepId,
      lesson: { ...libraryRowsVisibleTo(userId), contentStatus: "completed" },
    },
  });

  if (!step) {
    return "notPossible";
  }

  const existing = await tx.learnerSaying.findFirst({
    select: { id: true },
    where: {
      OR: [{ text }, ...(sayingId ? [{ id: sayingId }] : [])],
      goalId,
      removedAt: null,
      source: "buddy",
      teachingChanges: { some: { status: "applied" } },
      userId,
    },
  });

  if (!existing && !(await hasSayingRoom(tx, userId))) {
    return "full";
  }

  const saying =
    existing ??
    (sayingId
      ? await tx.learnerSaying.update({
          data: { removedAt: null },
          where: { id: sayingId, userId },
        })
      : await writeSaying(tx, { goalId, source: "buddy", sourceRef: questionId, text, userId }));

  await tx.teachingChange.update({
    data: { decidedAt: new Date(), sayingId: saying.id, status: "applied" },
    where: { id: changeId },
  });

  const drawings = await oweLessonFigures({
    goalId,
    lessonId: step.lessonId,
    previewStepId,
    tx,
    userId,
  });

  return drawings && drawings.openLessonRefused ? "limit" : "applied";
}
