import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import {
  ALPHABET_INTRO_DETAIL,
  readsNonLatinScript,
} from "../../library/language/alphabet/alphabet-intro";
import { loadReadingScripts } from "../reading-script/_utils/reader-script";

export type SkipAlphabetIntroResult = {
  status: "notFound" | "notLanguage" | "skipped" | "unauthorized";
};

export async function skipAlphabetIntro(goalId: string): Promise<SkipAlphabetIntroResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return { status: owned.status };
  }

  const { goal, userId } = owned;
  const scripts = await loadReadingScripts(userId);

  if (
    goal.kind !== "language" ||
    !goal.targetLanguage ||
    !readsNonLatinScript({ language: goal.targetLanguage, scripts })
  ) {
    return { status: "notLanguage" };
  }

  const result = await writeLearnerChange<SkipAlphabetIntroResult>(
    { planInputs: true, userId },
    async (tx) => {
      const admitted = await tx.query.goals.findFirst({ where: { id: goal.id, userId } });

      if (!admitted) {
        return unchanged({ status: "notFound" } as const);
      }

      await tx.execute(sql`
      SELECT id FROM goals WHERE id = ${goal.id}::uuid AND user_id = ${userId}::uuid FOR UPDATE
    `);

      const current = await tx.query.goals.findFirst({ where: { id: goal.id, userId } });

      if (!current) {
        return unchanged({ status: "notFound" } as const);
      }

      if (
        current.kind !== "language" ||
        !current.targetLanguage ||
        !readsNonLatinScript({
          language: current.targetLanguage,
          scripts: await loadReadingScripts(userId, tx),
        })
      ) {
        return unchanged({ status: "notLanguage" } as const);
      }

      const details = isJsonObject(current.details) ? current.details : {};

      if (details[ALPHABET_INTRO_DETAIL] === "skipped") {
        return unchanged({ status: "skipped" } as const);
      }

      foundRow(
        await tx
          .update(tables.goals)
          .set({ details: { ...details, [ALPHABET_INTRO_DETAIL]: "skipped" } })
          .where(eq(tables.goals.id, goal.id))
          .returning({ id: tables.goals.id }),
      );

      return { status: "skipped" } as const;
    },
  );

  revalidateCacheTags([getGoalsCacheTag(userId)]);

  return result;
}
