import "server-only";
import { type BrandPeriod, type TransactionClient, db, matching, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { listContractMonths } from "../../companies/money/contract-month";
import { countAiOwed } from "../../companies/money/count-ai-owed";
import { type Contract } from "../../contracts/contract";
import { getCountedDays } from "../../contracts/payment-days";
import { readContracts } from "../../contracts/read-contracts";
import { writeUsedPayment } from "../../contracts/write-used-payment";
import { endLastDays } from "../../teams/people/end-last-days";
import { type BillLine, readBillLines } from "./_utils/bill-lines";
import { readBillTerms } from "./_utils/bill-terms";
import { closePeriod } from "./_utils/close-period";
import { lockBill } from "./_utils/lock-bill";
import { listContractPeriodsToBill } from "./_utils/periods-to-bill";

/** What a month adds to what was agreed: its people, and the AI that isn't inside the price. */
function countOwed(lines: readonly BillLine[], contract: Contract): number {
  const ofKind = (kind: BillLine["kind"]) => lines.find((line) => line.kind === kind)?.cents ?? 0;
  return ofKind("people") + countAiOwed(ofKind("ai"), contract);
}

/**
 * Asks for what a contract's months added, once every month a payment covers is on a closed bill: until then its
 * amount could still change, and nobody can say it came. `day` is any of those days. Asking again changes nothing.
 */
async function askForUsed(
  tx: TransactionClient,
  { contract, day }: { contract: Contract; day: Date },
): Promise<void> {
  const counted = getCountedDays(contract, day);
  const now = new Date();
  const { subscriptionId, timeZone } = contract;
  const toDay = (date: Date) => getDateInTimeZone({ date, timeZone });

  if (!counted || !subscriptionId) {
    return;
  }

  const months = listContractMonths(contract, now)
    .map(({ startsAt }) => startsAt)
    .filter((startsAt) => counted.from <= toDay(startsAt) && toDay(startsAt) <= counted.to);

  const billed = await tx.query.brandPeriods.findMany({
    where: { billedAt: { isNotNull: true }, startsAt: { in: months }, subscriptionId },
  });

  // The one going on is among them, so nothing is asked for before its days are over.
  if (billed.length < months.length) {
    return;
  }

  const lines = await Promise.all(billed.map((period) => readBillLines(tx, period)));
  const amount = lines.reduce((total, one) => total + countOwed(one, contract), 0);
  await writeUsedPayment(tx, { amount, contractId: contract.id, dueOn: counted.to });
}

/** Closed and asked for in one write, so a run that died in the middle asks for nothing twice. */
async function billContractPeriod(period: BrandPeriod): Promise<void> {
  const { organizationId, subscriptionId } = period;

  await db.transaction(async (tx) => {
    await lockBill(tx, organizationId);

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

    const contracts = await readContracts({
      db: tx,
      now: new Date(),
      organizationIds: [organizationId],
      product: "teams",
    });

    const contract = contracts.find((one) => one.subscriptionId === subscriptionId);

    if (contract) {
      const day = getDateInTimeZone({ date: period.startsAt, timeZone: contract.timeZone });
      await askForUsed(tx, { contract, day });
    }
  });
}

/** Every month of a contract that's over. Nothing is sent: our team says what came. */
export async function billContractPeriods(organizationId: string): Promise<void> {
  const periods = await listContractPeriodsToBill(organizationId);

  if (periods.length === 0) {
    return;
  }

  const { product } = await readBillTerms(db, organizationId);

  if (product === "teams") {
    await endLastDays({ now: new Date(), organizationId });
  }

  // One at a time: each moves the work still running into the next.
  for (const period of periods) {
    // oxlint-disable-next-line no-await-in-loop -- A contract's months share its payments.
    await billContractPeriod(period);
  }
}
