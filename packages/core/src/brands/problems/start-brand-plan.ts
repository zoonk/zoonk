import "server-only";
import { type OnboardingDraft, prisma } from "@zoonk/db";
import { capitalizeFirst } from "@zoonk/utils/string";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { type RefusedUsage, isRefusedUsage } from "../../entitlements/contract";
import { createGoal } from "../../goals/_utils/create-goal-records";
import { getLearnerSession } from "../../users/get-session";
import { STARTS_AT_LESSON_ONE } from "../courses/company-start";
import { findMissingConsent, makeCurrent } from "./_utils/company-start";
import { readBrandUnderstanding } from "./_utils/read-understanding";
import { findOwnedRequest, getAnswerTarget } from "./_utils/request-view";
import { type AnswerCourse, ensureAnswerCourse } from "./answer-course";
import { type AnswerTarget } from "./brand-request-contract";

export type StartBrandPlanResult =
  | { goal: { id: string }; status: "created" | "existing"; userId: string }
  | RefusedUsage
  | { brandSlug: string; status: "consentNeeded" }
  | { status: "nothingToPlan" | "notFound" | "unauthorized" };

function toGoalDraft({
  course,
  draft,
  title,
}: {
  course: AnswerCourse;
  draft: OnboardingDraft;
  title: string;
}) {
  return {
    details: course.isWhole ? STARTS_AT_LESSON_ONE : {},
    displayName: title,
    kind: "learn" as const,
    language: draft.language,
    primaryCourseId: course.courseId,
    prompt: draft.prompt || title,
    title,
  };
}

/** The goal's own words are the person's; what its course is about comes from the problem. */
async function readPlanTitle({
  target,
  title,
}: {
  target: AnswerTarget;
  title: string;
}): Promise<string> {
  const problem =
    target.kind === "problem"
      ? await prisma.brandProblem.findUnique({ select: { title: true }, where: { id: target.id } })
      : null;

  return capitalizeFirst(problem?.title ?? title);
}

/**
 * Starts the plan of an understood request, on the company the person asked. The plan is exactly
 * the answer's chapter, which may still be being named. The same problem brought again opens the
 * plan already under way there.
 */
export async function startBrandPlan({
  agreed = false,
  requestId,
}: {
  /** They accept what the company sees. */
  agreed?: boolean;
  requestId: string;
}): Promise<StartBrandPlanResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const draft = await findOwnedRequest({ requestId, session });

  if (!draft) {
    return { status: "notFound" };
  }

  const understanding = readBrandUnderstanding(draft.understanding);
  const target = getAnswerTarget({ draft, understanding });
  const course = target && (await ensureAnswerCourse(target));

  if (!target || !course || understanding?.status !== "helps") {
    return { status: "nothingToPlan" };
  }

  const { organizationId } = draft;
  const brandSlug = await findMissingConsent({ agreed, organizationId, session });

  if (brandSlug) {
    return { brandSlug, status: "consentNeeded" };
  }

  const userId = session.user.id;
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const goalId = crypto.randomUUID();
  const title = await readPlanTitle({ target, title: understanding.need.title });

  const decision = await createGoal({
    companyRequest: { draftId: draft.id, problemId: draft.brandProblemId },
    courseStart: {
      country: null,
      courseId: course.courseId,
      details: course.isWhole
        ? { chapterId: null }
        : { chapterId: course.chapterId, endChapterId: course.chapterId },
    },
    draft: toGoalDraft({ course, draft, title }),
    id: goalId,
    input: { timeZone: draft.timeZone },
    organizationId,
    select: true,
    testedLanguage: null,
    userId,
    viewer,
  });

  if (decision.status === "existing") {
    await makeCurrent({ goalId: decision.goalId, organizationId, session });
    return { goal: { id: decision.goalId }, status: "existing", userId };
  }

  if (decision.status === "allowed") {
    await makeCurrent({ goalId, organizationId, session });
    return { goal: { id: goalId }, status: "created", userId };
  }

  return isRefusedUsage(decision) ? decision : { status: "unauthorized" };
}
