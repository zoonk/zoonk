import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { readSponsor } from "../learner/facts/sponsor";
import { readUsageTotals } from "../learner/facts/usage-totals";
import { getCompanyCostMicros } from "./_utils/admit-sponsor";
import { type EntitlementViewer } from "./_utils/entitlement-viewer";
import { type ClaimSubject } from "./_utils/find-sponsor";
import { claimGuestSpend, findGuestSiteId } from "./_utils/guest-spend-budget";
import { recordBundle } from "./_utils/record-bundle";
import { claimSponsoredBundle, loadSponsoredUsage } from "./_utils/sponsored-bundle";
import { loadUsageTotals } from "./_utils/usage-counts";
import {
  type BundleClaim,
  type UsageLedger,
  decideBundle,
  findClaimedTargets,
} from "./_utils/usage-ledger";
import { lockUsageForViewer } from "./_utils/usage-lock";
import { type UsageDecision } from "./contract";

/**
 * For a write that claims bundles one after another: takes the learner's usage lock and loads
 * their totals once, with which of `claims` they already hold.
 */
export async function openUsageLedgerInWrite({
  claims,
  now,
  subject,
  transaction,
  viewer,
}: {
  claims: readonly BundleClaim[];
  now: Date;
  subject?: ClaimSubject;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<UsageLedger> {
  await lockUsageForViewer({ transaction, userId: viewer.userId });

  const [totals, targets] = await Promise.all([
    loadUsageTotals({ client: transaction, now, userId: viewer.userId }),
    findClaimedTargets({ claims, client: transaction, userId: viewer.userId }),
  ]);

  const sponsored = await loadSponsoredUsage({ now, subject, transaction, viewer });

  return { ...targets, now, sponsored, totals, viewer };
}

/** GET-only: what the claims would meet now, to tell the learner before they ask. */
export async function readUsageLedger({
  claims,
  now,
  subject,
  viewer,
}: {
  claims: readonly BundleClaim[];
  now: Date;
  subject?: ClaimSubject;
  viewer: EntitlementViewer;
}): Promise<UsageLedger> {
  const sponsor = viewer.isGuest
    ? null
    : await readSponsor({ organizationId: viewer.organizationId, subject, userId: viewer.userId });

  const [totals, targets] = await Promise.all([
    readUsageTotals(viewer.userId, sponsor?.organizationId ?? null),
    findClaimedTargets({ claims, client: db, userId: viewer.userId }),
  ]);

  return { ...targets, now, totals, viewer: sponsor ? { ...viewer, tier: "plus" } : viewer };
}

/**
 * Claims a bundle in the caller's write, all or none, against the ledger the write opened; a
 * guest's also takes its cost from the day all guests share. A refusal writes nothing and returns
 * the ledger unchanged, so the write can go on to the next bundle. `sponsored` says the company
 * paid. The caller expires the allowance tag once it commits.
 */
export async function claimBundleInWrite({
  claims,
  ledger,
  transaction,
}: {
  claims: readonly BundleClaim[];
  ledger: UsageLedger;
  transaction: TransactionClient;
}): Promise<{ decision: UsageDecision; ledger: UsageLedger; sponsored?: boolean }> {
  const paid = await claimSponsoredBundle({ claims, ledger, transaction });

  if (paid) {
    return { decision: { status: "allowed" }, ledger: paid, sponsored: true };
  }

  const decided = decideBundle({ claims, ledger });

  if (decided.decision.status !== "allowed" || decided.recorded.length === 0) {
    return { decision: decided.decision, ledger: decided.ledger };
  }

  const { now, viewer } = ledger;
  const siteId = await findGuestSiteId({ transaction, viewer });

  const costMicros = decided.recorded.reduce(
    (sum, claim) =>
      sum + (siteId && !claim.existing ? getCompanyCostMicros(claim) : claim.costMicros),
    0,
  );

  const takesGuestBudget = viewer.isGuest && costMicros > 0;

  if (
    takesGuestBudget &&
    !(await claimGuestSpend({ costMicros, now, organizationId: siteId, transaction }))
  ) {
    return { decision: { status: "signUpRequired" }, ledger };
  }

  await recordBundle(transaction, { now, recorded: decided.recorded, userId: viewer.userId });

  return { decision: decided.decision, ledger: decided.ledger };
}
