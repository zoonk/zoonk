import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isAhead } from "./contract";
import { readContracts } from "./read-contracts";

const WHY = "Its only owner deleted their account";

/** For a company of Teams that closes with nobody left to run it. Its days until today are still owed. */
export async function endContractsOnClosing(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<void> {
  const contracts = await readContracts({
    db: tx,
    now,
    organizationIds: [organizationId],
    product: "teams",
  });

  for (const { id, stage, timeZone } of contracts.filter((contract) => isAhead(contract))) {
    // oxlint-disable-next-line no-await-in-loop -- Two at most: the one that runs and the next.
    await tx
      .update(tables.organizationContracts)
      .set({
        endedAt: now,
        endedWhy: WHY,
        ...(stage === "upcoming"
          ? { state: "takenBack" }
          : { endedOn: getDateInTimeZone({ date: now, timeZone }) }),
      })
      .where(eq(tables.organizationContracts.id, id));
  }
}
