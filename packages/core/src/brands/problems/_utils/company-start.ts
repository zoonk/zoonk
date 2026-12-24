import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import {
  getAllowanceCacheTag,
  getGoalsCacheTag,
  getLearningProfileCacheTag,
} from "../../../cache/tags";
import { type EntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import { type RefusedUsage, isRefusedUsage } from "../../../entitlements/contract";
import { createGoal } from "../../../goals/_utils/create-goal-records";
import { setActiveGoal } from "../../../goals/_utils/set-active-goal";
import { type LearnerSession } from "../../../users/get-session";
import { STARTS_AT_LESSON_ONE } from "../../courses/company-start";
import { saveConsent } from "../../sites/_utils/save-consent";
import { findBrandSubscription } from "../../sites/subscription";
import { type AnswerCourse } from "../answer-course";

/**
 * On a company's own site nobody gets this far without its notice. At zoonk.com an account accepts
 * it here first, since a subscribed company sees who learns with it: on its page, or with the start
 * itself (`agreed`), as an app asks. A company can't say yes for someone, so a request through its
 * site never does. A guest shares nothing.
 */
export async function findMissingConsent({
  agreed,
  organizationId,
  session,
}: {
  agreed: boolean;
  organizationId: string;
  session: LearnerSession;
}): Promise<string | null> {
  if (session.site || session.user.isAnonymous) {
    return null;
  }

  const [subscription, person, organization] = await Promise.all([
    findBrandSubscription({ organizationId }),
    prisma.brandPerson.findUnique({
      where: { organizationUser: { organizationId, userId: session.user.id } },
    }),
    prisma.organization.findUniqueOrThrow({
      select: { slug: true },
      where: { id: organizationId },
    }),
  ]);

  if (!subscription || person?.consentedAt) {
    return null;
  }

  if (!agreed) {
    return organization.slug;
  }

  await saveConsent({ organizationId, userId: session.user.id });
  return null;
}

/**
 * Opens a plan already under way. Someone who starts at zoonk.com studies there, so their Today
 * turns to it; a company's own site never moves it.
 */
async function makeCurrent({
  goalId,
  organizationId,
  session,
}: {
  goalId: string;
  organizationId: string;
  session: LearnerSession;
}): Promise<void> {
  const userId = session.user.id;

  await prisma.$transaction(async (tx) => {
    await setActiveGoal(tx, { activeGoalId: goalId, organizationId, userId });

    if (!session.site) {
      await setActiveGoal(tx, { activeGoalId: goalId, userId });
    }
  });

  revalidateCacheTags([
    getAllowanceCacheTag(userId),
    getGoalsCacheTag(userId),
    getLearningProfileCacheTag(userId),
  ]);
}

export type StartedCompanyPlan = {
  goal: { id: string };
  status: "created" | "existing";
  userId: string;
};

type CompanyGoal = Parameters<typeof createGoal>[0];

/**
 * Starts the plan that takes a company's course, or opens the one they have on it. What the company
 * pays and what the person may still start are decided as the goal is made.
 */
export async function startCompanyGoal({
  companyRequest,
  course,
  draft,
  organizationId,
  session,
  timeZone,
  viewer,
}: Pick<CompanyGoal, "companyRequest"> & {
  course: AnswerCourse;
  draft: Pick<CompanyGoal["draft"], "language" | "prompt" | "title">;
  organizationId: string;
  session: LearnerSession;
  timeZone: string;
  viewer: EntitlementViewer;
}): Promise<RefusedUsage | StartedCompanyPlan | { status: "unauthorized" }> {
  const { chapterId, courseId, isWhole } = course;
  const newId = crypto.randomUUID();
  const userId = session.user.id;

  const decision = await createGoal({
    companyRequest,
    courseStart: {
      country: null,
      courseId,
      details: isWhole ? { chapterId: null } : { chapterId, endChapterId: chapterId },
    },
    draft: {
      ...draft,
      details: isWhole ? STARTS_AT_LESSON_ONE : {},
      displayName: draft.title,
      kind: "learn",
      primaryCourseId: courseId,
    },
    id: newId,
    input: { timeZone },
    organizationId,
    select: true,
    testedLanguage: null,
    userId,
    viewer,
  });

  if (decision.status !== "existing" && decision.status !== "allowed") {
    return isRefusedUsage(decision) ? decision : { status: "unauthorized" };
  }

  const isNew = decision.status === "allowed";
  const goalId = isNew ? newId : decision.goalId;
  await makeCurrent({ goalId, organizationId, session });
  return { goal: { id: goalId }, status: isNew ? "created" : "existing", userId };
}
