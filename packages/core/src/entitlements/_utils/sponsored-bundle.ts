import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { readAiPrice } from "../../brands/billing/_utils/ai-price";
import { placeHolds } from "../../brands/billing/holds";
import { listHoldAsks } from "./admit-sponsor";
import { type EntitlementViewer } from "./entitlement-viewer";
import { type ClaimSubject, findLessonSponsor, findWorkSponsor } from "./find-sponsor";
import { recordBundle } from "./record-bundle";
import { loadUsageTotals } from "./usage-counts";
import {
  type BundleClaim,
  type SponsoredUsage,
  type UsageLedger,
  decideBundle,
} from "./usage-ledger";

export async function loadSponsoredUsage({
  now,
  subject,
  transaction,
  viewer,
}: {
  now: Date;
  subject?: ClaimSubject;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<SponsoredUsage | undefined> {
  const { isGuest, organizationId, userId } = viewer;

  if (isGuest || readAiPrice() === null) {
    return undefined;
  }

  const sponsor = await findWorkSponsor({ db: transaction, now, organizationId, subject, userId });

  return sponsor
    ? {
        sponsor,
        totals: await loadUsageTotals({
          client: transaction,
          now,
          sponsorId: sponsor.organizationId,
          userId,
        }),
      }
    : undefined;
}

/** A lesson in the bundle has to be one the same company pays for, as a start on its own is. */
async function paysEveryLesson({
  claims,
  ledger,
  organizationId,
  transaction,
}: {
  claims: readonly BundleClaim[];
  ledger: UsageLedger;
  organizationId: string;
  transaction: TransactionClient;
}): Promise<boolean> {
  const lessons = claims.filter(({ kind }) => kind === "lessonStart");

  const sponsors = await Promise.all(
    lessons.map(({ targetId }) =>
      findLessonSponsor({
        db: transaction,
        now: ledger.now,
        subject: { goalId: ledger.sponsored?.sponsor.goalId ?? undefined, lessonId: targetId },
        userId: ledger.viewer.userId,
      }),
    ),
  );

  return sponsors.every((sponsor) => sponsor?.organizationId === organizationId);
}

/** The whole bundle on the company's bill, or null to decide it on the learner's own plan. */
export async function claimSponsoredBundle({
  claims,
  ledger,
  transaction,
}: {
  claims: readonly BundleClaim[];
  ledger: UsageLedger;
  transaction: TransactionClient;
}): Promise<UsageLedger | null> {
  const { now, sponsored, viewer } = ledger;

  if (!sponsored) {
    return null;
  }

  const { sponsor, totals } = sponsored;
  const { organizationId } = sponsor;

  const decided = decideBundle({
    claims,
    ledger: { ...ledger, totals, viewer: { ...viewer, tier: "plus" } },
  });

  if (
    decided.decision.status !== "allowed" ||
    decided.recorded.length === 0 ||
    !(await paysEveryLesson({ claims: decided.recorded, ledger, organizationId, transaction }))
  ) {
    return null;
  }

  const held = await placeHolds(transaction, {
    asks: decided.recorded.flatMap((claim) =>
      listHoldAsks({
        generated: claim.generated && !claim.existing,
        kind: claim.kind,
        sponsor: { billsFinish: true },
        targetId: claim.targetId,
        userId: viewer.userId,
      }),
    ),
    goalId: sponsor.goalId ?? claims.find(({ kind }) => kind === "goal")?.targetId,
    now,
    organizationId,
    userId: viewer.userId,
  });

  if (held.status !== "held") {
    return null;
  }

  await recordBundle(transaction, {
    now,
    recorded: decided.recorded,
    sponsorId: organizationId,
    userId: viewer.userId,
  });

  return {
    ...ledger,
    claimed: decided.ledger.claimed,
    sponsored: { sponsor, totals: decided.ledger.totals },
  };
}
