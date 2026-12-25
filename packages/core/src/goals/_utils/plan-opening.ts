import "server-only";
import { type Goal, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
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

  const goal = foundRow(
    await tx.query.goals.findFirst({
      columns: { openingLessonId: true, openingStartedAt: true, planRevealedAt: true },
      where: { id },
    }),
  );

  const first = items.find((item) => LEARN_KINDS.has(item.kind) && item.status === "todo");

  if (
    goal.planRevealedAt ||
    !first?.lessonId ||
    first.lessonId === goal.openingLessonId ||
    isOpeningStarted(goal)
  ) {
    return;
  }

  foundRow(
    await tx
      .update(tables.goals)
      .set({ openingLessonId: first.lessonId, openingSkill: null })
      .where(eq(tables.goals.id, id))
      .returning({ id: tables.goals.id }),
  );
}
