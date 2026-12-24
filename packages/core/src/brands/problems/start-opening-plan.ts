import "server-only";
import { and, getAddressWhere, listOf, prisma } from "@zoonk/db";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../../entitlements/_utils/entitlement-viewer";
import { type RefusedUsage, isRefusedUsage } from "../../entitlements/contract";
import { createGoal } from "../../goals/_utils/create-goal-records";
import { getLearnerSession } from "../../users/get-session";
import { findBrandSubscription } from "../sites/subscription";
import { findMissingConsent, makeCurrent } from "./_utils/company-start";
import { pickSiteLanguage } from "./_utils/open-brand-site";
import { ensureAnswerCourse } from "./answer-course";

export type StartOpeningPlanResult =
  | { goal: { id: string }; status: "created" | "existing"; userId: string }
  | RefusedUsage
  | { brandSlug: string; status: "consentNeeded" }
  | { status: "closed" | "notFound" | "subscriptionNeeded" | "unauthorized" };

async function findOpening({ brandSlug, openingSlug }: { brandSlug: string; openingSlug: string }) {
  const opening = await prisma.orm.public.BrandOpening.where((row, tools) =>
    and(
      row.organization.some((organization) =>
        and(
          getAddressWhere(brandSlug)(organization, tools),
          organization.brandSite.some((brandSite) =>
            and(
              brandSite.claimedAt.isNotNull(),
              brandSite.removedAt.isNull(),
              brandSite.state.eq("ready"),
            ),
          ),
        ),
      ),
      row.slug.eq(openingSlug),
    ),
  )
    .include("organization", (organization) => organization.include("brandSite"))
    .first();

  const site = opening?.organization?.brandSite;
  return opening && site ? { ...opening, site } : null;
}

/** The company pays when it chose to and subscribes. Otherwise it takes the person's own Plus. */
async function needsOwnPlus({
  organizationId,
  paysJobPrep,
  viewer,
}: {
  organizationId: string;
  paysJobPrep: boolean;
  viewer: EntitlementViewer;
}): Promise<boolean> {
  return (
    viewer.tier !== "plus" &&
    !(paysJobPrep && (await findBrandSubscription({ organizationId })) !== null)
  );
}

/**
 * Starts the plan that prepares someone for one of a company's jobs, on zoonk.com, from wherever
 * the job shows. Everyone's plan for a job is the same course. A closed job starts nothing new and
 * keeps the plans it has. The company is told who prepares, never what they answer.
 */
export async function startOpeningPlan({
  agreed = false,
  brandSlug,
  language,
  openingSlug,
  timeZone,
}: {
  /** They accept what the company sees. */
  agreed?: boolean;
  brandSlug: string;
  language: string;
  openingSlug: string;
  timeZone?: string;
}): Promise<StartOpeningPlanResult> {
  const [session, viewer, opening] = await Promise.all([
    getLearnerSession(),
    getEntitlementViewer(),
    findOpening({ brandSlug, openingSlug }),
  ]);

  if (!session || !viewer) {
    return { status: "unauthorized" };
  }

  if (!opening || (session.site && session.site.organizationId !== opening.organizationId)) {
    return { status: "notFound" };
  }

  if (viewer.isGuest) {
    return { status: "signUpRequired" };
  }

  const { organizationId, site } = opening;
  const target = { id: opening.id, kind: "opening" } as const;
  const planLanguage = pickSiteLanguage({ language, languages: listOf(site.languages) });
  const isOpen = opening.status === "open";

  if (!isOpen) {
    return { status: "closed" };
  }

  if (await needsOwnPlus({ organizationId, paysJobPrep: site.paysJobPrep, viewer })) {
    return { status: "subscriptionNeeded" };
  }

  const missingConsent = await findMissingConsent({ agreed, organizationId, session });

  if (missingConsent) {
    return { brandSlug: missingConsent, status: "consentNeeded" };
  }

  const course = await ensureAnswerCourse({ ...target, language: planLanguage });

  if (!course) {
    return { status: "notFound" };
  }

  const userId = session.user.id;
  const goalId = crypto.randomUUID();

  const decision = await createGoal({
    companyRequest: { openingId: opening.id },
    courseStart: {
      country: null,
      courseId: course.courseId,
      details: { chapterId: course.chapterId, endChapterId: course.chapterId },
    },
    draft: {
      details: {},
      displayName: opening.title,
      kind: "learn",
      language: planLanguage,
      primaryCourseId: course.courseId,
      prompt: opening.title,
      title: opening.title,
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
    const id = decision.status === "existing" ? decision.goalId : goalId;
    await makeCurrent({ goalId: id, organizationId, session });

    return {
      goal: { id },
      status: decision.status === "existing" ? "existing" : "created",
      userId,
    };
  }

  return isRefusedUsage(decision) ? decision : { status: "unauthorized" };
}
