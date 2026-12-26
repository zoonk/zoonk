import "server-only";
import { getBrandAmounts } from "@zoonk/company-prices/brand-amounts";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { defineApprovedAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { sitePageTags } from "../sites/get-site";

async function savePaying(organizationId: string, paysJobPrep: boolean): Promise<void> {
  foundRow(
    await db
      .update(tables.brandSites)
      .set({ paysJobPrep })
      .where(eq(tables.brandSites.organizationId, organizationId))
      .returning({ id: tables.brandSites.id }),
  );

  revalidateCourseContent(sitePageTags(organizationId));
}

/**
 * Puts what people use to prepare for the company's jobs on its bill, so it's an owner's to decide.
 * The approval names the prices it showed.
 */
export const payForApplicants = defineApprovedAction({
  input: z.strictObject({}),
  passkey: "fromTools",
  read: () => Promise.resolve({ details: { prices: getBrandAmounts() }, status: "ready" as const }),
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
