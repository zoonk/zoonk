import { type FollowUp, type Goal, db, foundRow, tables } from "@zoonk/db";

/** The rebuild a goal's change owes. */
export function owedRebuildFixture(
  goal: Pick<Goal, "id" | "userId">,
  attrs: Partial<Pick<FollowUp, "failedAt">> = {},
) {
  return db
    .insert(tables.followUps)
    .values({
      input: { goalId: goal.id },
      key: goal.id,
      kind: "rebuildGoalCurriculum",
      userId: goal.userId,
      ...attrs,
    })
    .returning()
    .then(foundRow);
}
