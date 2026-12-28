import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { holdOwnLearning } from "../../teams/cover/hold-own-learning";
import { type UsageDecision } from "../contract";
import { listOwnAsks } from "./admit-cover";
import { type EntitlementViewer } from "./entitlement-viewer";
import { recordBundle } from "./record-bundle";
import { loadUsageTotals } from "./usage-counts";
import { type BundleClaim, type UsageLedger, decideBundle } from "./usage-ledger";

export async function loadCoveredUsage({
  now,
  transaction,
  viewer: { payerId, userId },
}: {
  now: Date;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<UsageLedger["covered"]> {
  return payerId
    ? {
        organizationId: payerId,
        totals: await loadUsageTotals({ client: transaction, now, sponsorId: payerId, userId }),
      }
    : undefined;
}

type Decided = { decision: UsageDecision; ledger: UsageLedger; payerId?: string };

/**
 * The whole bundle on the bill of the company the learner works for. With `waits` it has no room, and their own free
 * plan answers first. Null leaves it to that plan alone.
 */
export async function claimCoveredBundle({
  claims,
  ledger,
  transaction,
}: {
  claims: readonly BundleClaim[];
  ledger: UsageLedger;
  transaction: TransactionClient;
}): Promise<(Decided & { waits: boolean }) | null> {
  const {
    covered,
    now,
    viewer: { userId },
  } = ledger;

  if (!covered) {
    return null;
  }

  const { organizationId, totals } = covered;
  const decided = decideBundle({ claims, ledger: { ...ledger, totals } });
  const { decision, recorded } = decided;

  if (decision.status !== "allowed" || recorded.length === 0) {
    return { decision, ledger, waits: false };
  }

  const [main] = recorded;

  const held = await holdOwnLearning(transaction, {
    asks: recorded.flatMap((claim) => listOwnAsks(claim)),
    goalId: recorded.find(({ kind }) => kind === "goal")?.targetId,
    kind: main?.kind ?? "lessonStart",
    now,
    organizationId,
    userId,
  });

  if (held.status === "notCovered") {
    return null;
  }

  if (held.status === "waits") {
    return { decision: { limit: held.limit, status: "limitReached" }, ledger, waits: true };
  }

  await recordBundle(transaction, { now, recorded, sponsorId: organizationId, userId });

  return {
    decision,
    ledger: {
      ...ledger,
      claimed: decided.ledger.claimed,
      covered: { organizationId, totals: decided.ledger.totals },
    },
    payerId: organizationId,
    waits: false,
  };
}
