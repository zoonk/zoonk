import "server-only";
import { prisma } from "@zoonk/db";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { startableLessonWhere } from "../lesson-player/_utils/lesson-rows";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import { type SaveExplorationInput, saveExplorationInputSchema } from "./contract";

export type SaveExplorationResult = { status: "notFound" | "saved" | "unauthorized" };

/**
 * Keeps what the learner last left on an explorable screen in this goal, so it reopens there. It
 * replaces the earlier values and never touches answers: grading never reads it.
 */
export async function saveExploration({
  goalId,
  input,
}: {
  goalId: string;
  input: SaveExplorationInput;
}): Promise<SaveExplorationResult> {
  const owned = await findOwnedGoal(goalId);
  const parsed = saveExplorationInputSchema.safeParse(input);

  if (owned.status !== "ready") {
    return owned;
  }

  if (!parsed.success) {
    return { status: "notFound" };
  }

  const { stepId, values } = parsed.data;

  const step = await prisma.step.findFirst({
    select: { id: true },
    where: { id: stepId, lesson: startableLessonWhere(owned.userId), ...CURRENT_STEPS },
  });

  if (!step) {
    return { status: "notFound" };
  }

  await prisma.explorationInput.upsert({
    create: { goalId: owned.goal.id, stepId, userId: owned.userId, values },
    update: { values },
    where: { goalStep: { goalId: owned.goal.id, stepId } },
  });

  return { status: "saved" };
}
