import "server-only";
import { prisma } from "@zoonk/db";
import { readActiveGoal } from "../../learner/facts/learning-profile";
import { type AppliedFigure } from "../teaching-change-contract";
import { toTutorFigureView } from "./teaching-change-view";

export async function appliedFigures({
  stepIds,
  userId,
}: {
  stepIds: string[];
  userId: string;
}): Promise<AppliedFigure[]> {
  const goal = await readActiveGoal(userId);

  if (!goal) {
    return [];
  }

  const changes = await prisma.teachingChange.findMany({
    orderBy: [{ decidedAt: "desc" }, { id: "desc" }],
    select: { id: true, question: { select: { figure: true } } },
    where: {
      goalId: goal.id,
      question: { figure: { status: "ready", stepId: { in: stepIds }, userId } },
      saying: { removedAt: null, userId },
      status: "applied",
      userId,
    },
  });

  return changes.flatMap(({ id, question }) => {
    const stepId = question.figure?.stepId;
    const figure = toTutorFigureView(question.figure);
    return stepId && figure?.content ? [{ changeId: id, content: figure.content, stepId }] : [];
  });
}
