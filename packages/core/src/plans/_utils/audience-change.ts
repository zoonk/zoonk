import "server-only";
import { type Goal, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { setGoalRebuildAudience } from "../../goals/goal-rebuild-follow-up";

export type LessonAudience = "general" | "practitioner";

type AudienceGoal = Pick<Goal, "audience" | "audienceChoice" | "id" | "userId">;

export function getBuiltAudience(goal: Pick<Goal, "audience">): LessonAudience {
  return goal.audience === "practitioner" ? "practitioner" : "general";
}

/**
 * Internal: the learner's own answer, inside a write that holds their lock. Their choice wins over
 * any later verdict, and the rebuild it owes writes the new lessons while the current ones stay
 * playable: `Goal.audience` moves only when the new lessons are published.
 */
export async function writeAudienceChoice({
  audience,
  goal,
  tx,
}: {
  audience: LessonAudience;
  goal: AudienceGoal;
  tx: TransactionClient;
}): Promise<boolean> {
  if (goal.audienceChoice !== audience) {
    foundRow(
      await tx
        .update(tables.goals)
        .set({ audienceChoice: audience })
        .where(eq(tables.goals.id, goal.id))
        .returning({ id: tables.goals.id }),
    );
  }

  return setGoalRebuildAudience({
    audience: getBuiltAudience(goal) === audience ? undefined : audience,
    db: tx,
    goal,
  });
}
