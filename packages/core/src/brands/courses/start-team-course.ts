import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import {
  getAllowanceCacheTag,
  getGoalsCacheTag,
  getLearningProfileCacheTag,
} from "../../cache/tags";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { type RefusedUsage, isRefusedUsage } from "../../entitlements/contract";
import { createGoal } from "../../goals/_utils/create-goal-records";
import { setActiveGoal } from "../../goals/_utils/set-active-goal";
import { NO_PLACEMENT } from "../../goals/instrument-level";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { TEAM_COURSE, endTeamStudy } from "../team/_utils/end-team-study";

export type StartTeamCourseResult =
  | BrandRefusal
  | RefusedUsage
  | { status: "subscriptionNeeded" }
  | {
      goal: { id: string };
      /** They haven't accepted what the company sees of its learners, so its site asks them first. */
      needsConsent: boolean;
      status: "created" | "existing";
    };

/** The whole team takes the same course, so nobody is asked what they know or placed ahead. */
const STARTS_AT_LESSON_ONE = { ...NO_PLACEMENT, answered: ["level"] };

/**
 * Someone removed while their plan was being made has no plan. Waits out a removal under way, so
 * either it takes the plan or this does.
 */
async function keepForMembers(membership: { organizationId: string; userId: string }) {
  const { organizationId, userId } = membership;

  return prisma.$transaction(async (tx) => {
    const members = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM members
      WHERE organization_id = ${organizationId}::uuid AND user_id = ${userId}::uuid
      FOR SHARE
    `;

    if (members.length > 0) {
      return true;
    }

    await endTeamStudy(tx, { organizationId, userIds: [userId] });
    return false;
  });
}

/** Their Today at the company turns to it. */
async function openPlan(place: { goalId: string; organizationId: string; userId: string }) {
  const { goalId, organizationId, userId } = place;

  await prisma.$transaction((tx) =>
    setActiveGoal(tx, { activeGoalId: goalId, organizationId, userId }),
  );

  revalidateCacheTags([
    getAllowanceCacheTag(userId),
    getGoalsCacheTag(userId),
    getLearningProfileCacheTag(userId),
  ]);

  const person = await prisma.brandPerson.findUnique({
    where: { organizationUser: { organizationId, userId } },
  });

  return !person?.consentedAt;
}

/**
 * Starts the plan of a course only the company's team may study, for someone on it. They're known
 * by their place on the team, since a dashboard opens before anyone accepts what the company sees.
 * Starting it again opens the plan already under way. It ends the moment they leave the team
 * (`endTeamStudy`).
 */
export async function startTeamCourse({
  courseId,
  organizationId: asked,
  timeZone,
}: {
  courseId: string;
  organizationId?: string;
  timeZone?: string;
}): Promise<StartTeamCourseResult> {
  const actor = await getBrandEditor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId, userId } = actor;

  const [viewer, course] = await Promise.all([
    getEntitlementViewerFor(userId),
    isUuid(courseId)
      ? prisma.course.findFirst({
          where: {
            ...TEAM_COURSE,
            archivedAt: null,
            id: courseId,
            organization: { brandSite: { removedAt: null }, id: organizationId },
          },
        })
      : null,
  ]);

  if (!viewer || !course) {
    return { status: "notFound" };
  }

  const newId = crypto.randomUUID();

  const decision = await createGoal({
    courseStart: { country: null, courseId: course.id, details: { chapterId: null } },
    draft: {
      details: STARTS_AT_LESSON_ONE,
      displayName: course.title,
      kind: "learn",
      language: course.language,
      primaryCourseId: course.id,
      prompt: course.title,
      title: course.title,
    },
    id: newId,
    input: { timeZone: timeZone ?? "UTC" },
    organizationId,
    select: true,
    testedLanguage: null,
    userId,
    viewer: { ...viewer, organizationId },
  });

  if (decision.status !== "existing" && decision.status !== "allowed") {
    return isRefusedUsage(decision) ? decision : { status: "unauthorized" };
  }

  if (!(await keepForMembers({ organizationId, userId }))) {
    return { status: "notFound" };
  }

  const isNew = decision.status === "allowed";
  const goalId = isNew ? newId : decision.goalId;
  const needsConsent = await openPlan({ goalId, organizationId, userId });
  return { goal: { id: goalId }, needsConsent, status: isNew ? "created" : "existing" };
}
