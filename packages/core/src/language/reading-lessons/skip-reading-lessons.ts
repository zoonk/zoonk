import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { loadReadingScripts } from "../reading-script/_utils/reader-script";
import { READING_LESSONS_DETAIL, meetsNewScript } from "./knows-script";

export type SkipReadingLessonsResult = {
  status: "notFound" | "notLanguage" | "skipped" | "unauthorized";
};

/**
 * The learner already reads the script, so the reading lessons they haven't done leave their plan.
 */
export async function skipReadingLessons(goalId: string): Promise<SkipReadingLessonsResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return { status: owned.status };
  }

  const { goal, userId } = owned;

  const result = await writeLearnerChange<SkipReadingLessonsResult>(
    { planInputs: true, userId },
    async (tx) => {
      await tx.execute(sql`
      SELECT id FROM goals WHERE id = ${goal.id}::uuid AND user_id = ${userId}::uuid FOR UPDATE
    `);

      const current = await tx.query.goals.findFirst({ where: { id: goal.id, userId } });

      if (!current) {
        return unchanged({ status: "notFound" } as const);
      }

      if (
        current.kind !== "language" ||
        !meetsNewScript({ goal: current, scripts: await loadReadingScripts(userId, tx) })
      ) {
        return unchanged({ status: "notLanguage" } as const);
      }

      const details = isJsonObject(current.details) ? current.details : {};

      if (details[READING_LESSONS_DETAIL] === "skipped") {
        return unchanged({ status: "skipped" } as const);
      }

      foundRow(
        await tx
          .update(tables.goals)
          .set({ details: { ...details, [READING_LESSONS_DETAIL]: "skipped" } })
          .where(eq(tables.goals.id, goal.id))
          .returning({ id: tables.goals.id }),
      );

      return { status: "skipped" } as const;
    },
  );

  if (result.status === "skipped") {
    await refreshGoalPath({ goalId, keepsOpenUndo: true, onConflict: "yield" });
  }

  revalidateCacheTags([getGoalsCacheTag(userId)]);

  return result;
}
