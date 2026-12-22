import "server-only";
import { readRecentCountries } from "../../learner/facts/recent-countries";
import { getLearnerSession } from "../../users/get-session";
import { findOwnedDraft, loadDraftView } from "./_utils/onboarding-draft";
import { toPathDraftView } from "./_utils/path-draft-view";
import { type OnboardingDraftView } from "./onboarding-contract";

export type OnboardingDraftResult =
  | { draft: OnboardingDraftView; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/** Requires draft ownership; uncached because generation and learner edits change it. */
export async function getOnboardingDraft({
  draftId,
}: {
  draftId: string;
}): Promise<OnboardingDraftResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const draft = await findOwnedDraft({
    draftId,
    organizationId: session.site?.organizationId,
    userId: session.user.id,
  });

  if (!draft) {
    return { status: "notFound" };
  }

  return { draft: await loadDraftView(draft, readRecentCountries), status: "ready" };
}

export async function getPathOnboardingDraft(input: Parameters<typeof getOnboardingDraft>[0]) {
  const result = await getOnboardingDraft(input);
  return "draft" in result ? { ...result, draft: toPathDraftView(result.draft) } : result;
}
