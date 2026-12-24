import "server-only";
import { type ProfileQuestion, and, found } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { after } from "next/server";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { trackOnboardingProgress } from "../../analytics/track-onboarding-progress";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "../../cache/tags";
import {
  changesAudienceAnswers,
  oweAudienceJudgments,
} from "../../goals/_utils/owe-audience-judgments";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getSession } from "../../users/get-session";
import { findOnboardingGoalIds } from "../../view-models/onboarding/_utils/onboarding-goals";
import { oweProfileTools } from "./_utils/owe-profile-tools";
import { toProfileQuestionSavedEvent } from "./_utils/profile-question-event";
import {
  PROFILE_QUESTIONS,
  PROFILE_QUESTION_VERSIONS,
  getUnansweredProfileQuestions,
} from "./profile-question-rules";

export async function skipProfileQuestions({
  goalId,
  locale = "en",
  questions,
  forever = false,
}: {
  goalId: string;
  locale?: SupportedLocale;
  questions: ProfileQuestion[];
  forever?: boolean;
}): Promise<{ status: "saved" } | { status: "notFound" | "unauthorized" }> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!isUuid(goalId)) {
    return { status: "notFound" };
  }

  const userId = session.user.id;

  const saved = await writeLearnerChange<{
    status: "saved" | "notFound";
    changed: boolean;
    skipped: ProfileQuestion[];
  }>({ userId }, async (tx) => {
    const goal = await tx.orm.public.Goal.where({ id: goalId, userId }).first();

    if (!goal) {
      return unchanged({ changed: false, skipped: [], status: "notFound" as const });
    }

    const [answers, profile] = await Promise.all([
      tx.orm.public.ProfileAnswer.where({ userId }).select("question", "version").all(),
      tx.orm.public.UserLearningProfile.where({ userId }).select("memoryEnabled").first(),
    ]);

    const memoryEnabled = profile?.memoryEnabled ?? true;

    const skipped = getUnansweredProfileQuestions({
      answered: Object.fromEntries(answers.map((answer) => [answer.question, answer.version])),
      goal,
      memoryEnabled,
    }).filter((question) => forever || questions.includes(question));

    if (forever) {
      const missing = PROFILE_QUESTIONS.filter(
        (question) => !answers.some((answer) => answer.question === question),
      );

      if (missing.length === 0) {
        return unchanged({ changed: false, skipped: [], status: "saved" as const });
      }

      await tx.orm.public.ProfileAnswer.createAndCount(
        missing.map((question) => ({
          answeredAt: new Date(),
          outcome: "declined",
          question,
          userId,
          version: PROFILE_QUESTION_VERSIONS[question],
        })),
      );

      if (changesAudienceAnswers(missing)) {
        await oweAudienceJudgments({ tx, userId });
      }

      await oweProfileTools({ changedQuestions: missing, locale, memoryEnabled, tx, userId });
      return { changed: true, skipped, status: "saved" as const };
    }

    const goalIds = await findOnboardingGoalIds(goal, tx);

    const goals = await tx.orm.public.Goal.where((row) =>
      and(row.id.in(goalIds), row.userId.eq(userId)),
    ).all();

    const changed = await Promise.all(
      goals.map(async (item) => {
        const details = isJsonObject(item.details) ? item.details : {};

        const answered = Array.isArray(details.answered)
          ? details.answered.filter((id): id is string => typeof id === "string")
          : [];

        const next = [...new Set([...answered, ...questions])];

        if (next.length === answered.length) {
          return false;
        }

        await found(
          tx.orm.public.Goal.where({ id: item.id }).updateAll({
            details: { ...details, answered: next },
          }),
        );

        return true;
      }),
    );

    if (!changed.some(Boolean)) {
      return unchanged({ changed: false, skipped: [], status: "saved" as const });
    }

    if (changesAudienceAnswers(questions)) {
      await oweAudienceJudgments({ tx, userId });
    }

    await oweProfileTools({ changedQuestions: skipped, locale, memoryEnabled, tx, userId });
    return { changed: true, skipped, status: "saved" as const };
  });

  if (saved.changed) {
    revalidateCacheTags([getGoalsCacheTag(userId), getLearningProfileCacheTag(userId)]);
  }

  if (saved.skipped.length > 0) {
    const bulk = forever || questions.length !== 1;

    after(() =>
      trackLearnerEvents({
        events: bulk
          ? [{ name: "Profile Questions Skipped", properties: { remaining: saved.skipped.length } }]
          : saved.skipped.map((question) =>
              toProfileQuestionSavedEvent({
                from: "onboarding",
                input: { answer: null, question },
              }),
            ),
        goalId,
        locale,
        userId,
      }),
    );

    if (!bulk) {
      trackOnboardingProgress({
        at: Date.now(),
        goalId,
        question: saved.skipped[0],
        stage: "question_answered",
      });
    }
  }

  return { status: saved.status };
}
