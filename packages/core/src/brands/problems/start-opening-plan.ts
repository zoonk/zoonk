import "server-only";
import { db, getAddressWhere } from "@zoonk/db";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../../entitlements/_utils/entitlement-viewer";
import { type RefusedUsage } from "../../entitlements/contract";
import { getLearnerSession } from "../../users/get-session";
import { findBrandSubscription } from "../sites/subscription";
import {
  type StartedCompanyPlan,
  findMissingConsent,
  startCompanyGoal,
} from "./_utils/company-start";
import { pickSiteLanguage } from "./_utils/open-brand-site";
import { ensureAnswerCourse } from "./answer-course";

export type StartOpeningPlanResult =
  | RefusedUsage
  | StartedCompanyPlan
  | { brandSlug: string; status: "consentNeeded" }
  | { status: "closed" | "notFound" | "subscriptionNeeded" | "unauthorized" };

function findOpening({ brandSlug, openingSlug }: { brandSlug: string; openingSlug: string }) {
  return db.query.brandOpenings
    .findFirst({
      where: {
        organization: {
          ...getAddressWhere(brandSlug),
          brandSite: {
            claimedAt: { isNotNull: true },
            removedAt: { isNull: true },
            state: "ready",
          },
        },
        slug: openingSlug,
      },
      with: { organization: { with: { brandSite: true } } },
    })
    .then((row) => row ?? null);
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

  const site = opening?.organization.brandSite;

  if (
    !opening ||
    !site ||
    (session.site && session.site.organizationId !== opening.organizationId)
  ) {
    return { status: "notFound" };
  }

  if (viewer.isGuest) {
    return { status: "signUpRequired" };
  }

  const { organizationId } = opening;
  const target = { id: opening.id, kind: "opening" } as const;
  const planLanguage = pickSiteLanguage({ language, languages: site.languages });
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

  return startCompanyGoal({
    companyRequest: { openingId: opening.id },
    course,
    draft: { language: planLanguage, prompt: opening.title, title: opening.title },
    organizationId,
    session,
    timeZone: timeZone ?? "UTC",
    viewer,
  });
}
