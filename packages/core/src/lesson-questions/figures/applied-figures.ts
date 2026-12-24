import "server-only";
import { type TransactionClient, and, prisma } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { readAdmittedActiveGoal } from "../../learner/facts/learning-profile";
import { readOpenedLessonGoal } from "../../learner/facts/lesson-progress-runs";
import { type AppliedFigure } from "../teaching-change-contract";
import { isDrawnForm } from "./figure-template";
import { toTutorFigureView } from "./teaching-change-view";

export async function preferredForm(db: TransactionClient, goalId: string, userId: string) {
  const change = await db.orm.public.TeachingChange.where((row) =>
    and(
      row.goalId.eq(goalId),
      row.saying.some((saying) => and(saying.removedAt.isNull(), saying.userId.eq(userId))),
      row.status.eq("applied"),
      row.userId.eq(userId),
    ),
  )
    .orderBy([(row) => row.decidedAt.desc(), (row) => row.id.desc()])
    .select("form", "id")
    .first();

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

  const change = goalId && (await preferredForm(prisma, goalId, userId));

  if (!change) {
    return {};
  }

  const rows = await prisma.orm.public.TutorFigure.where((row) =>
    and(row.form.eq(change.form), row.stepId.in(stepIds)),
  ).all();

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
