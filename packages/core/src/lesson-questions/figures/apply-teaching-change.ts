import "server-only";
import {
  type TeachingChange,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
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
  const step = await tx.query.steps.findFirst({
    columns: { lessonId: true },
    where: {
      ...CURRENT_STEPS,
      id: stepId,
      lesson: { ...libraryRowsVisibleTo(userId), contentStatus: "completed" },
    },
  });

  if (!step) {
    return "notPossible";
  }

  const existing = await tx.query.learnerSayings.findFirst({
    columns: { id: true },
    where: {
      OR: [{ text }, ...(sayingId ? [{ id: sayingId }] : [])],
      goalId,
      removedAt: { isNull: true },
      source: "buddy",
      teachingChanges: { status: "applied" },
      userId,
    },
  });

  if (!existing && !(await hasSayingRoom(tx, userId))) {
    return "full";
  }

  const saying =
    existing ??
    (sayingId
      ? foundRow(
          await tx
            .update(tables.learnerSayings)
            .set({ removedAt: null })
            .where(matching.learnerSayings({ id: sayingId, userId }))
            .returning(),
        )
      : await writeSaying(tx, { goalId, source: "buddy", sourceRef: questionId, text, userId }));

  foundRow(
    await tx
      .update(tables.teachingChanges)
      .set({ decidedAt: new Date(), sayingId: saying.id, status: "applied" })
      .where(eq(tables.teachingChanges.id, changeId))
      .returning({ id: tables.teachingChanges.id }),
  );

  const drawings = await oweLessonFigures({
    goalId,
    lessonId: step.lessonId,
    previewStepId,
    tx,
    userId,
  });

  return drawings && drawings.openLessonRefused ? "limit" : "applied";
}
