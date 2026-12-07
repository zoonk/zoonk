import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getAlphabetIdentityKey } from "../../library/language/alphabet/alphabet-identity";
import {
  ALPHABET_INTRO_DETAIL,
  readsNonLatinScript,
} from "../../library/language/alphabet/alphabet-intro";
import { oweStartedDaySettlements } from "../../sessions/_utils/owe-started-day-settlements";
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
      const admitted = await tx.goal.findFirst({ where: { id: goal.id, userId } });

      if (!admitted) {
        return unchanged({ status: "notFound" } as const);
      }

      const lesson = admitted.targetLanguage
        ? await tx.lesson.findUnique({
            select: { id: true },
            where: {
              languageIdentity: {
                identityKey: getAlphabetIdentityKey(admitted.targetLanguage),
                language: admitted.language,
              },
            },
          })
        : null;

      /** Lock blocks before goals to match queue writers and avoid deadlocks. */
      const blocks = lesson
        ? await tx.$queryRaw<{ id: string; sessionId: string }[]>`
          SELECT block.id, block.session_id AS "sessionId" FROM study_session_blocks AS block
          JOIN study_sessions AS session ON session.id = block.session_id
          WHERE block.lesson_id = ${lesson.id}::uuid AND block.status = 'pending'
            AND session.goal_id = ${goal.id}::uuid AND session.user_id = ${userId}::uuid
          ORDER BY block.id FOR UPDATE OF block
        `
        : [];

      await tx.$queryRaw`
      SELECT id FROM goals WHERE id = ${goal.id}::uuid AND user_id = ${userId}::uuid FOR UPDATE
    `;

      const current = await tx.goal.findFirst({ where: { id: goal.id, userId } });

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

      if (lesson) {
        await tx.studySessionBlock.updateMany({
          data: { status: "skipped" },
          where: {
            id: { in: blocks.map((block) => block.id) },
            lessonId: lesson.id,
            session: { goalId: goal.id, userId },
            status: "pending",
          },
        });

        await oweStartedDaySettlements(tx, blocks);
      }

      await tx.goal.update({
        data: { details: { ...details, [ALPHABET_INTRO_DETAIL]: "skipped" } },
        where: { id: goal.id },
      });

      return { status: "skipped" } as const;
    },
  );

  revalidateCacheTags([getGoalsCacheTag(userId)]);

  return result;
}
