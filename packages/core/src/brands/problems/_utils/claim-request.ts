import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type EntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import { claimAssistInWrite } from "../../../entitlements/claim-usage";
import { type UsageDecision } from "../../../entitlements/contract";

/** Reading a request, matching its problem and writing its answer's outline. */
const REQUEST_MICROS = 60_000;

type ClaimedRequest =
  | Exclude<UsageDecision, { status: "allowed" }>
  /** Null leaves the request to the person's own allowance, for as long as it runs. */
  | { brandHoldId: string | null; status: "allowed" };

/**
 * Decides once who pays for a request, in the write that saves it: the company it's for, wherever
 * the person asked, or their own allowance. The request keeps the answer, and its runs read it.
 */
export async function claimRequest({
  organizationId,
  transaction,
  viewer,
}: {
  organizationId: string;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<ClaimedRequest> {
  const usage = await claimAssistInWrite({
    costMicros: REQUEST_MICROS,
    runCostMicros: REQUEST_MICROS,
    transaction,
    viewer: { ...viewer, organizationId },
  });

  return usage.status === "allowed"
    ? { brandHoldId: usage.holdId ?? null, status: "allowed" }
    : usage;
}
