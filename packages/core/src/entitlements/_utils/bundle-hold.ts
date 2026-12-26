import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { findHold } from "../../brands/billing/holds";
import { toUsageHold } from "./admit-sponsor";
import { type ClaimedUse, findCoveredHold } from "./claim-payer";
import { type UsageLedger } from "./usage-ledger";

/**
 * What a company set aside for one use its bundle admitted, for the run that follows to carry. The use's own claim says
 * who took it, on a first ask or a retry, and it's only paid for from a goal that company still pays for.
 *
 * Shared content has one hold of the company whose page someone learns on, whoever asks, and one a person from the
 * company they work for.
 */
export async function findBundleHold(
  transaction: TransactionClient,
  { claim, goalId, ledger }: { claim: ClaimedUse; goalId: string; ledger: UsageLedger },
): Promise<string | undefined> {
  const { covered, now, sponsored, viewer } = ledger;
  const { userId } = viewer;

  const claimed = await transaction.query.usageRecords.findFirst({
    columns: { sponsorOrganizationId: true },
    where: { ...claim, userId },
  });

  const organizationId = claimed?.sponsorOrganizationId;

  if (!organizationId) {
    return undefined;
  }

  if (sponsored?.sponsor.organizationId === organizationId) {
    const hold = await findHold({ db: transaction, ...toUsageHold(claim) });
    return hold?.organizationId === organizationId ? hold.id : undefined;
  }

  if (covered?.organizationId !== organizationId) {
    return undefined;
  }

  const holdId = await findCoveredHold(transaction, {
    ...claim,
    now,
    organizationId,
    subject: { goalId },
    userId,
  });

  return holdId ?? undefined;
}
