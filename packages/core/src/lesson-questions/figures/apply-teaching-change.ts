import "server-only";
import { type TeachingChange, type TransactionClient, and, found, or } from "@zoonk/db";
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
  const step = await tx.orm.public.Step.where({ ...CURRENT_STEPS, id: stepId })
    .where((row) =>
      row.lesson.some((lesson) =>
        and(libraryRowsVisibleTo(userId)(lesson), lesson.contentStatus.eq("completed")),
      ),
    )
    .select("lessonId")
    .first();

  if (!step) {
    return "notPossible";
  }

  const existing = await tx.orm.public.LearnerSaying.where({
    goalId,
    removedAt: null,
    source: "buddy",
    userId,
  })
    .where((row) =>
      and(
        or(row.text.eq(text), ...(sayingId ? [row.id.eq(sayingId)] : [])),
        row.teachingChanges.some({ status: "applied" }),
      ),
    )
    .select("id")
    .first();

  if (!existing && !(await hasSayingRoom(tx, userId))) {
    return "full";
  }

  const saying =
    existing ??
    (sayingId
      ? await found(
          tx.orm.public.LearnerSaying.where({ id: sayingId, userId }).updateAll({
            removedAt: null,
          }),
        )
      : await writeSaying(tx, { goalId, source: "buddy", sourceRef: questionId, text, userId }));

  await found(
    tx.orm.public.TeachingChange.where({ id: changeId }).updateAll({
      decidedAt: new Date(),
      sayingId: saying.id,
      status: "applied",
    }),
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
