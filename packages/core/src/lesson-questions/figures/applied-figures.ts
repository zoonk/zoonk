import "server-only";
import { type TransactionClient, db, desc } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { readAdmittedActiveGoal } from "../../learner/facts/learning-profile";
import { readOpenedLessonGoal } from "../../learner/facts/lesson-progress-runs";
import { type AppliedFigure } from "../teaching-change-contract";
import { isDrawnForm } from "./figure-template";
import { toTutorFigureView } from "./teaching-change-view";

export async function preferredForm(client: TransactionClient, goalId: string, userId: string) {
  const change = await client.query.teachingChanges.findFirst({
    columns: { form: true, id: true },
    orderBy: (row) => [desc(row.decidedAt), desc(row.id)],
    where: { goalId, saying: { removedAt: { isNull: true }, userId }, status: "applied", userId },
  });

  return change && isDrawnForm(change.form) ? { form: change.form, id: change.id } : null;
}

export async function appliedFigures({
  learner: { organizationId, userId },
  lessonId,
  stepIds,
}: {
  learner: LearnerScope;
  lessonId: string;
  stepIds: string[];
}): Promise<{ appliedFigures?: AppliedFigure[]; pendingChangeId?: string }> {
  if (stepIds.length === 0) {
    return {};
  }

  const opened = await readOpenedLessonGoal(userId, lessonId, organizationId);
  const active = opened ? null : await readAdmittedActiveGoal(userId);
  const goalId = opened ?? active?.id;

  const change = goalId && (await preferredForm(db, goalId, userId));

  if (!change) {
    return {};
  }

  const rows = await db.query.tutorFigures.findMany({
    where: { form: change.form, stepId: { in: [...stepIds] } },
  });

  const figures = rows.flatMap((row) => {
    const figure = toTutorFigureView(row);

    return figure?.content
      ? [{ changeId: change.id, content: figure.content, stepId: row.stepId }]
      : [];
  });

  return {
    ...(figures.length > 0 && { appliedFigures: figures }),
    ...(rows.length < stepIds.length || rows.some((row) => row.status === "drawing")
      ? { pendingChangeId: change.id }
      : {}),
  };
}
