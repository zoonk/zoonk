import "server-only";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { type RefusedUsage, type UsageDecision } from "../../entitlements/contract";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getLearnerSession } from "../../users/get-session";
import { toWrittenTarget } from "./_utils/academy-target";
import { claimRequest } from "./_utils/claim-request";
import { readBrandUnderstanding } from "./_utils/read-understanding";
import { findOwnedRequest, getAnswerTarget, toBrandRequestView } from "./_utils/request-view";
import { type AnswerTarget, type BrandRequestView } from "./brand-request-contract";

type Missing = { status: "notFound" } | { status: "unauthorized" };

/** Requires the request to be the person's own. Uncached: its run changes it. */
export async function getBrandRequest({
  requestId,
}: {
  requestId: string;
}): Promise<Missing | { request: BrandRequestView; status: "ready" }> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const draft = await findOwnedRequest({ requestId, session });

  return draft
    ? { request: await toBrandRequestView(draft), status: "ready" }
    : { status: "notFound" };
}

type Retry = Exclude<UsageDecision, { status: "allowed" }> | { status: "ready" };

/**
 * Lets a request that failed be read again, claiming its allowance again once, since that reading
 * may already have been paid for. One that's understood or still being read needs none.
 */
export async function retryBrandRequest({
  requestId,
}: {
  requestId: string;
}): Promise<
  Missing | RefusedUsage | { request: BrandRequestView; status: "read" | "reading" | "start" }
> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const draft = await findOwnedRequest({ requestId, session });
  const viewer = draft && (await getEntitlementViewer());
  const organizationId = draft?.organizationId;

  if (!draft || !viewer || !organizationId) {
    return { status: "notFound" };
  }

  if (draft.status !== "failed") {
    const status = draft.status === "understood" ? "read" : "reading";
    return { request: await toBrandRequestView(draft), status };
  }

  const retried = await writeLearnerChange<Retry>({ userId: session.user.id }, async (tx) => {
    const count =
      (
        await tx
          .update(tables.onboardingDrafts)
          .set({ runId: null, status: "understanding" })
          .where(matching.onboardingDrafts({ id: draft.id, status: "failed" }))
      ).rowCount ?? 0;

    if (count === 0) {
      return unchanged({ status: "ready" });
    }

    const usage = await claimRequest({ organizationId, transaction: tx, viewer });

    if (usage.status !== "allowed") {
      return unchanged(usage);
    }

    foundRow(
      await tx
        .update(tables.onboardingDrafts)
        .set({ brandHoldId: usage.brandHoldId })
        .where(eq(tables.onboardingDrafts.id, draft.id))
        .returning({ id: tables.onboardingDrafts.id }),
    );

    return { status: "ready" };
  });

  if (retried.status !== "ready") {
    return retried;
  }

  revalidateCacheTags([getAllowanceCacheTag(session.user.id)]);

  const current = foundRow(await db.query.onboardingDrafts.findFirst({ where: { id: draft.id } }));
  return { request: await toBrandRequestView(current), status: "start" };
}

/** Internal: the request was just read by its own run or start. What its plan would answer. */
export async function findRequestAnswer(requestId: string): Promise<AnswerTarget | null> {
  const draft = await db.query.onboardingDrafts.findFirst({ where: { id: requestId } });

  const target =
    draft && getAnswerTarget({ draft, understanding: readBrandUnderstanding(draft.understanding) });

  return target ? toWrittenTarget(target) : null;
}
