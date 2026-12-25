import "server-only";
import {
  type BrandPeriod,
  db,
  eq,
  foundRow,
  matching,
  tables,
  type TransactionClient,
} from "@zoonk/db";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { countAiOwed } from "../../companies/money/count-ai-owed";
import { type BillLine, readBillLines } from "./_utils/bill-lines";
import { closePeriod } from "./_utils/close-period";
import { lockBill } from "./_utils/lock-bill";
import { listContractPeriodsToBill } from "./_utils/periods-to-bill";

type Agreed = { aiInside: boolean | null; aiInsideUpTo: bigint | null; id: string };

/** What the month adds to what was agreed: its people, and the AI that isn't inside the price. */
function countOwed(lines: readonly BillLine[], contract: Agreed): bigint {
  const ofKind = (kind: BillLine["kind"]) => lines.find((line) => line.kind === kind)?.cents ?? 0;
  return BigInt(ofKind("people") + countAiOwed(ofKind("ai"), contract));
}

/** The next payment nobody made yet, from the month's last day on. Past the contract's last one, a new one. */
async function addToPayment(
  tx: TransactionClient,
  { contractId, owed, period }: { contractId: string; owed: bigint; period: BrandPeriod },
): Promise<void> {
  const lastDay = toUTCMidnight(new Date(period.endsAt.getTime() - MS_PER_DAY));

  const next = await tx.query.contractPayments.findFirst({
    orderBy: { dueOn: "asc" },
    where: { contractId, dueOn: { gte: lastDay }, paidOn: { isNull: true } },
  });

  if (next) {
    foundRow(
      await tx
        .update(tables.contractPayments)
        .set({ amount: (next.amount ?? 0n) + owed })
        .where(eq(tables.contractPayments.id, next.id))
        .returning({ id: tables.contractPayments.id }),
    );
  } else if (owed > 0n) {
    await tx.insert(tables.contractPayments).values({ amount: owed, contractId, dueOn: lastDay });
  }
}

/** Closed and added to a payment in one write, so a run that died in the middle adds nothing twice. */
async function billContractPeriod(period: BrandPeriod): Promise<void> {
  await db.transaction(async (tx) => {
    await lockBill(tx, period.organizationId);

    const count =
      (
        await tx
          .update(tables.brandPeriods)
          .set({ billedAt: new Date() })
          .where(matching.brandPeriods({ billedAt: { isNull: true }, id: period.id }))
      ).rowCount ?? 0;

    if (count === 0) {
      return;
    }

    await closePeriod(tx, period);

    const contract = await tx.query.organizationContracts.findFirst({
      columns: { aiInside: true, aiInsideUpTo: true, id: true },
      where: { subscriptionId: period.subscriptionId },
    });

    if (contract) {
      const owed = countOwed(await readBillLines(tx, period), contract);
      await addToPayment(tx, { contractId: contract.id, owed, period });
    }
  });
}

/** Every month of a contract that ended goes on its next payment. Nothing is sent: our team says what came. */
export async function billContractPeriods(organizationId: string): Promise<void> {
  const periods = await listContractPeriodsToBill(organizationId);

  // One at a time: each moves the work still running into the next.
  for (const period of periods) {
    // oxlint-disable-next-line no-await-in-loop -- A contract's months share its payments.
    await billContractPeriod(period);
  }
}
