import "server-only";
import { db } from "@zoonk/db";
import { capitalizeFirst } from "@zoonk/utils/string";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { type RefusedUsage } from "../../entitlements/contract";
import { getLearnerSession } from "../../users/get-session";
import {
  type StartedCompanyPlan,
  findMissingConsent,
  startCompanyGoal,
} from "./_utils/company-start";
import { readBrandUnderstanding } from "./_utils/read-understanding";
import { findOwnedRequest, getAnswerTarget } from "./_utils/request-view";
import { ensureAnswerCourse } from "./answer-course";
import { type AnswerTarget } from "./brand-request-contract";

export type StartBrandPlanResult =
  | RefusedUsage
  | StartedCompanyPlan
  | { brandSlug: string; status: "consentNeeded" }
  | { status: "nothingToPlan" | "notFound" | "unauthorized" };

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
      ? await db.query.brandProblems.findFirst({
          columns: { title: true },
          where: { id: target.id },
        })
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

  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const title = await readPlanTitle({ target, title: understanding.need.title });

  return startCompanyGoal({
    companyRequest: { draftId: draft.id, problemId: draft.brandProblemId },
    course,
    draft: { language: draft.language, prompt: draft.prompt || title, title },
    organizationId,
    session,
    timeZone: draft.timeZone,
    viewer,
  });
}
