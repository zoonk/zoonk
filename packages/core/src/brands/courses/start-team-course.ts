import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { type RefusedUsage, isRefusedUsage } from "../../entitlements/contract";
import { createGoal } from "../../goals/_utils/create-goal-records";
import { getLearnerSession } from "../../users/get-session";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { makeCurrent } from "../problems/_utils/company-start";
import { readAnswerCourse } from "../problems/answer-course";
import { endTeamStudy } from "../team/_utils/end-team-study";

export type StartTeamCourseResult =
  | BrandRefusal
  | RefusedUsage
  | { goal: { id: string }; status: "created" | "existing"; userId: string };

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

    await endTeamStudy(tx, { organizationId });
    return false;
  });
}

/**
 * Starts the plan of a course only the company's team may study, for someone on it, at the company.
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
  const [actor, session, viewer] = await Promise.all([
    getBrandActor({ organizationId: asked, role: "member" }),
    getLearnerSession(),
    getEntitlementViewer(),
  ]);

  if (actor.status !== "ready") {
    return actor;
  }

  if (!session || !viewer || session.user.id !== actor.userId) {
    return { status: "unauthorized" };
  }

  const { organizationId, userId } = actor;

  const course = isUuid(courseId)
    ? await prisma.course.findFirst({ where: { id: courseId, organizationId } })
    : null;

  const answer = course && (await readAnswerCourse({ id: course.id, kind: "team" }));

  if (!course || !answer) {
    return { status: "notFound" };
  }

  const goalId = crypto.randomUUID();

  const decision = await createGoal({
    courseStart: {
      country: null,
      courseId: course.id,
      details: { chapterId: answer.chapterId, endChapterId: answer.chapterId },
    },
    draft: {
      details: {},
      displayName: course.title,
      kind: "learn",
      language: course.language,
      primaryCourseId: course.id,
      prompt: course.title,
      title: course.title,
    },
    id: goalId,
    input: { timeZone: timeZone ?? "UTC" },
    organizationId,
    select: true,
    testedLanguage: null,
    userId,
    viewer,
  });

  if (decision.status === "existing" || decision.status === "allowed") {
    if (!(await keepForMembers({ organizationId, userId }))) {
      return { status: "notFound" };
    }

    const isNew = decision.status === "allowed";
    const id = isNew ? goalId : decision.goalId;
    await makeCurrent({ goalId: id, organizationId, session });
    return { goal: { id }, status: isNew ? "created" : "existing", userId };
  }

  return isRefusedUsage(decision) ? decision : { status: "unauthorized" };
}
