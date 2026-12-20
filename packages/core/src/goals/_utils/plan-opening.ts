import "server-only";
import { DbNull, type Goal, type TransactionClient } from "@zoonk/db";
import { type PathItem } from "../../plans/path/path-item";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";
import { isOpeningStarted } from "./ready-opening";

/** Until the plan is shown, its goal's first lesson is the one its Start opens. */
export async function settlePlanOpening(
  tx: TransactionClient,
  { goal: { id, kind }, items }: { goal: Pick<Goal, "id" | "kind">; items: readonly PathItem[] },
): Promise<void> {
  if (kind === "explain") {
    return;
  }

  const goal = await tx.goal.findUniqueOrThrow({
    select: { openingLessonId: true, openingStartedAt: true, planRevealedAt: true },
    where: { id },
  });

  const first = items.find((item) => LEARN_KINDS.has(item.kind) && item.status === "todo");

  if (
    goal.planRevealedAt ||
    !first?.lessonId ||
    first.lessonId === goal.openingLessonId ||
    isOpeningStarted(goal)
  ) {
    return;
  }

  await tx.goal.update({
    data: { openingLessonId: first.lessonId, openingSkill: DbNull },
    where: { id },
  });
}
