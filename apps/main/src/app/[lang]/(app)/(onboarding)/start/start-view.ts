import { getGoalLimit } from "@/lib/goals/goal-limit-reason";
import {
  getAllowanceCacheTag,
  getGoalsCacheTag,
  getOnboardingDraftsCacheTag,
} from "@zoonk/core/cache/tags";
import { findGoalStartLimit } from "@zoonk/core/entitlements/find-goal-start-limit";
import { getAllowance } from "@zoonk/core/entitlements/get-allowance";
import { getSession } from "@zoonk/core/users/get-session";
import { getOnboardingDraft } from "@zoonk/core/view-models/onboarding/get-onboarding-draft";
import { getOnboardingResume } from "@zoonk/core/view-models/onboarding/get-onboarding-resume";
import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { getStartMaterial } from "@zoonk/core/view-models/onboarding/start-material";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";

async function loadDraft(draftId: string | null): Promise<OnboardingDraftView | null> {
  if (!draftId || !isUuid(draftId)) {
    return null;
  }

  const result = await getOnboardingDraft({ draftId });
  return result.status === "ready" ? result.draft : null;
}

/** Kept for the learner's browser so the page opens from its prefetch; creating a goal checks the limit again. */
export async function loadStartView(draftId: string | null, restore = false) {
  "use cache: private";

  const session = await getSession();

  if (session) {
    cacheTag(
      getGoalsCacheTag(session.user.id),
      getAllowanceCacheTag(session.user.id),
      getOnboardingDraftsCacheTag(session.user.id),
    );
  }

  const [draft, goalLimit, allowance, material] = await Promise.all([
    loadDraft(draftId),
    findGoalStartLimit(),
    session ? getAllowance() : null,
    restore && session && !session.user.isAnonymous ? getStartMaterial() : null,
  ]);

  const isGuestLimit = goalLimit?.tier === "guest";

  return {
    allowance,
    canAttach: Boolean(session && !session.user.isAnonymous),
    draft,
    goalLimit: goalLimit && !isGuestLimit ? getGoalLimit(goalLimit) : null,
    hasSession: Boolean(session),
    needsAccount: isGuestLimit,
    unsent: material && session ? { ...material, owner: session.user.id } : null,
  };
}

/** The goal whose questions the learner hasn't finished, read fresh; null when there's none. */
export async function findGoalInSetup(): Promise<string | null> {
  const result = await getOnboardingResume();
  return result.status === "ready" && result.resume?.kind === "goal" ? result.resume.goalId : null;
}
