import "server-only";
import { DbNull, type Goal, type TransactionClient } from "@zoonk/db";
import { type BuiltPathItem } from "../../plans/path/build-path";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";
import { isOpeningStarted } from "./ready-opening";

/**
 * Runs in the write that saves a path. Until the plan is shown, the goal's first lesson is one its
 * plan holds: a goal without one takes the plan's first lesson once it's outlined, and one the plan
 * dropped gives way, unless the learner already opened it.
 */
export async function settlePlanOpening(
  tx: TransactionClient,
  {
    goal: { id, kind },
    items,
  }: { goal: Pick<Goal, "id" | "kind">; items: readonly BuiltPathItem[] },
): Promise<void> {
  if (kind === "explain") {
    return;
  }

  const goal = await tx.goal.findUniqueOrThrow({
    select: { createdAt: true, openingLessonId: true, planRevealedAt: true, userId: true },
    where: { id },
  });

  const held = items.some(
    (item) =>
      item.lessonId !== null &&
      item.lessonId === goal.openingLessonId &&
      (item.status === "todo" || item.status === "done"),
  );

  const first = items.find((item) => LEARN_KINDS.has(item.kind) && item.status === "todo");

  if (goal.planRevealedAt || held || !first?.lessonId || (await isOpeningStarted(tx, goal))) {
    return;
  }

  await tx.goal.update({
    data: { openingLessonId: first.lessonId, openingSkill: DbNull },
    where: { id },
  });
}
