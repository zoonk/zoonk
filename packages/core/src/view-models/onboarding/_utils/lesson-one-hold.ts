import "server-only";
import { type Goal, db } from "@zoonk/db";
import { readEntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import { getRequestInstant } from "../../../learner/facts/request-instant";
import { readUsageTotals } from "../../../learner/facts/usage-totals";
import { readGuestLessonAsk } from "../../../lookahead/lesson-ask";
import { type LessonOneHeld } from "../../../sessions/next-hold-contract";
import { loadLessonHolds } from "../../../stops/_utils/next-hold";
import { type OnboardingFirstLesson } from "../onboarding-contract";
import { isPlanRevealOwed } from "../onboarding-steps";

/** No row has it, so it reads as a lesson the learner never started. */
const NO_LESSON = "00000000-0000-0000-0000-000000000000";

/**
 * What holds lesson 1 before the learner tries to start it, while setup still leads to it: the lesson
 * cap, as on Learn, and for a guest also a lesson nobody would be let write.
 */
export async function readLessonOneHold({
  firstLesson,
  goal,
}: {
  /** Null, or without an id, while nobody knows which lesson it is. */
  firstLesson: { id: string | null; status: OnboardingFirstLesson["status"] } | null;
  goal: Parameters<typeof loadLessonHolds>[0]["goal"] & Pick<Goal, "kind" | "planRevealedAt">;
}): Promise<LessonOneHeld | null> {
  if (!isPlanRevealOwed(goal) || firstLesson?.status === "done") {
    return null;
  }

  const viewer = await readEntitlementViewer();

  if (!viewer) {
    return null;
  }

  const { userId } = viewer;
  const lessonId = firstLesson?.id ?? null;

  if (viewer.isGuest) {
    const organizationId = viewer.organizationId ?? goal.organizationId;
    const written = firstLesson?.status === "ready";
    const { hold } = await readGuestLessonAsk(userId, organizationId, lessonId, written);
    return hold;
  }

  // Whether the company pays for one of its goal's lessons is known once the lesson is.
  if (viewer.sponsorId || (!lessonId && goal.organizationId)) {
    return null;
  }

  const holds = await loadLessonHolds({
    client: db,
    facts: { subscribed: viewer.ownTier === "plus" },
    goal,
    lessonIds: [lessonId ?? NO_LESSON],
    lessonUsage: { isGuest: false, read: () => readUsageTotals(userId, null) },
    now: await getRequestInstant(),
  });

  const hold = holds.get(lessonId ?? NO_LESSON);
  return hold ? { ...hold, playsReady: false } : null;
}
