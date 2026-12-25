import "server-only";
import { type GoalUnderstanding } from "@zoonk/ai/tasks/goals/understand-goal";
import { type OnboardingDraft, db, foundRow, jsonAt, matching, sameAs, tables } from "@zoonk/db";
import { after } from "next/server";
import { type AnalyticsPlatform } from "../../../analytics/shared-properties";
import { trackLearnerEvents } from "../../../analytics/track-learner-event";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getOnboardingDraftsCacheTag } from "../../../cache/tags";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { getClassifiedKind } from "./classified-kind";
import { type FoundExam } from "./exam-facts";
import { getMaterialIntent } from "./material-intent";
import { getLearnerToday, toUnderstandingView } from "./understanding-view";

/** Persists the card using the draft's learner-local today and carries its identity into each goal. */
export async function completeDraft({
  draft,
  exams,
  understanding,
  platform,
}: {
  draft: Pick<
    OnboardingDraft,
    "id" | "language" | "materialIntent" | "prompt" | "sourceIds" | "timeZone" | "userId"
  >;
  exams: readonly (FoundExam | null)[];
  understanding: GoalUnderstanding;
  platform?: AnalyticsPlatform | null;
}): Promise<OnboardingDraft> {
  const profile = await db.query.userLearningProfiles.findFirst({
    where: { userId: draft.userId },
  });

  const view = await toUnderstandingView({
    context: {
      goal: draft.prompt,
      homeCountry: profile?.homeCountry ?? null,
      language: draft.language,
      onboardingId: draft.id,
      today: getLearnerToday(draft.timeZone),
    },
    exams,
    understanding,
  });

  // Inferred with the reading it comes from, never before: until then the column is only a choice.
  const materialIntent = getMaterialIntent({
    chosen: draft.materialIntent,
    sourceIds: draft.sourceIds,
    understanding,
  });

  const saved = await writeLearnerChange({ userId: draft.userId }, async (tx) => {
    const count =
      (
        await tx
          .update(tables.onboardingDrafts)
          .set({ materialIntent, status: "understood", understanding: view })
          .where(
            matching.onboardingDrafts({
              NOT: {
                RAW: (row) => jsonAt(row.understanding).eq(view),
                materialIntent: sameAs(materialIntent),
                status: "understood",
              },
              id: draft.id,
              userId: draft.userId,
            }),
          )
      ).rowCount ?? 0;

    const current = foundRow(
      await tx.query.onboardingDrafts.findFirst({ where: { id: draft.id } }),
    );

    const outcome = { changed: count > 0, draft: current };

    return count === 0 ? unchanged(outcome) : outcome;
  });

  if (saved.changed) {
    revalidateCacheTags([getOnboardingDraftsCacheTag(draft.userId)]);
    const at = Date.now();

    after(() =>
      trackLearnerEvents({
        events: [
          {
            name: "Goal Classified",
            properties: {
              at,
              duration_ms: Math.max(0, at - saved.draft.createdAt.getTime()),
              onboarding_id: draft.id,
              result: getClassifiedKind(view),
            },
          },
        ],
        locale: draft.language,
        platform,
        userId: draft.userId,
      }),
    );
  }

  return saved.draft;
}
