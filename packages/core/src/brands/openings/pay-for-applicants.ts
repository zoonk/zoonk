import "server-only";
import { BRAND_PRICES } from "@zoonk/brand-prices/amounts";
import { prisma } from "@zoonk/db";
import { z } from "zod";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { defineBrandAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { sitePageTags } from "../sites/get-site";

async function savePaying(organizationId: string, paysJobPrep: boolean): Promise<void> {
  await prisma.brandSite.update({ data: { paysJobPrep }, where: { organizationId } });
  revalidateCourseContent(sitePageTags(organizationId));
}

/**
 * Puts what people use to prepare for the company's jobs on its bill, so it's an owner's to decide.
 * The approval names the prices it showed.
 */
export const payForApplicants = defineBrandAction({
  input: z.strictObject({}),
  read: () =>
    Promise.resolve({
      details: {
        finishedLessonCents: BRAND_PRICES.finishedLesson,
        newLessonAiCents: BRAND_PRICES.newLessonAi,
      },
      status: "ready" as const,
    }),
  returnPath: DASHBOARD_PATHS.jobs,
  role: "owner",
  async run({ organizationId }) {
    await savePaying(organizationId, true);
    return { status: "done" };
  },
});

/** Stopping spends nothing, so an admin does it with no passkey, whether or not the plan is live. */
export async function stopPayingForApplicants({
  organizationId,
}: { organizationId?: string } = {}): Promise<BrandRefusal | { status: "saved" }> {
  const actor = await getBrandActor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  await savePaying(actor.organizationId, false);
  return { status: "saved" };
}
