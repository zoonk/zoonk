import "server-only";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getOnboardingDraftsCacheTag } from "../../cache/tags";
import { getLearnerSession } from "../../users/get-session";
import { type ResumeDraft, findResumeDraft } from "./_utils/resume-draft";

export async function getUnfinishedOnboardingDraft(): Promise<ResumeDraft | null> {
  "use cache: private";

  const session = await getLearnerSession();

  // A goal is described on zoonk.com, so a company's own site never has one to go back to.
  if (!session || session.site) {
    return null;
  }

  cacheTag(getGoalsCacheTag(session.user.id), getOnboardingDraftsCacheTag(session.user.id));
  return findResumeDraft(session.user.id);
}
