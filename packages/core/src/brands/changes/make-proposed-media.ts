import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { ofScope } from "../../content-fixes/_utils/fix-scope";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { logBrandChange } from "./_utils/log-change";
import { companyScope } from "./_utils/submit-changes";

/**
 * Says yes to making the pictures and audio a tool's proposal needs, on the company's bill. Only
 * someone who may approve does, and what comes back is still theirs to approve or turn down. A
 * second press finds nothing left to start.
 */
export async function makeProposedMedia({
  batchId,
  organizationId,
}: {
  batchId: string;
  organizationId: string;
}): Promise<BrandRefusal | { status: "started" | "subscriptionNeeded" }> {
  const actor = await getBrandEditor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  if (!isUuid(batchId)) {
    return { status: "notFound" };
  }

  await db.transaction(async (tx) => {
    const started = await tx
      .update(tables.contentFixes)
      .set({ mediaOwedAt: new Date(), mediaUnconfirmed: false })
      .where(
        matching.contentFixes({
          ...ofScope(companyScope(actor)),
          batchId,
          mediaUnconfirmed: true,
          status: "proposed",
        }),
      )
      .returning({ id: tables.contentFixes.id, proposerId: tables.contentFixes.proposerId });

    const [first] = started;

    // The proposer's, where a raised limit looks for work that waited (`resumeCompanyWork`).
    await oweFollowUps({
      db: tx,
      followUps: started.map(({ id }) => ({
        input: { fixId: id },
        kind: "prepareContentFixMedia" as const,
      })),
      userId: first?.proposerId ?? actor.userId,
    });
  });

  logBrandChange({ action: "makeMedia", actor, batchId, outcome: "started" });
  return { status: "started" };
}
