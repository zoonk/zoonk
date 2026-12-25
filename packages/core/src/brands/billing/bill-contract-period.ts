import "server-only";
import {
  type BrandPeriod,
  type OrganizationContract,
  type TransactionClient,
  db,
  matching,
  tables,
} from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { countAiOwed } from "../../companies/money/count-ai-owed";
import { readContractRuns } from "../../companies/money/find-live-plan";
import { addToPayments, endPayments } from "../../contracts/contract-payments";
import { getPersonPaymentDay } from "../../contracts/payment-days";
import { type BillLine, readBillLines } from "./_utils/bill-lines";
import { readBillTerms } from "./_utils/bill-terms";
import { closePeriod } from "./_utils/close-period";
import { lockBill } from "./_utils/lock-bill";
import { listContractPeriodsToBill } from "./_utils/periods-to-bill";

/** What the month adds to what was agreed: its people, and the AI that isn't inside the price. */
function countOwed(
  lines: readonly BillLine[],
  contract: Pick<OrganizationContract, "aiInside" | "aiInsideUpTo">,
): bigint {
  const ofKind = (kind: BillLine["kind"]) => lines.find((line) => line.kind === kind)?.cents ?? 0;
  return BigInt(ofKind("people") + countAiOwed(ofKind("ai"), contract));
}

/** An installment for everybody comes when it was agreed, and what a month adds goes with the next one. */
function getPaymentDay(
  {
    endsOn,
    payEveryMonths,
    priceUnit,
    startsOn,
  }: Pick<OrganizationContract, "endsOn" | "payEveryMonths" | "priceUnit" | "startsOn">,
  day: Date,
): Date {
  return priceUnit === "personMonth" && startsOn && endsOn
    ? getPersonPaymentDay({ everyMonths: payEveryMonths, firstDay: startsOn, lastDay: endsOn }, day)
    : day;
}

async function askForMonth(tx: TransactionClient, period: BrandPeriod): Promise<void> {
  const { organizationId, subscriptionId } = period;
  const contract = await tx.query.organizationContracts.findFirst({ where: { subscriptionId } });

  if (!contract) {
    return;
  }

  const { planName, timeZone } = await readBillTerms(tx, organizationId);

  const [lines, runs] = await Promise.all([
    readBillLines(tx, period),
    readContractRuns(tx, { organizationId, planName }),
  ]);

  const contractId = contract.id;
  const { endsAt } = runs.find(({ id }) => id === subscriptionId) ?? { endsAt: null };
  const isLast = endsAt !== null && endsAt <= period.endsAt;
  const end = getDateInTimeZone({ date: isLast ? endsAt : period.endsAt, timeZone });
  const lastDay = addDays(end, -1);

  await addToPayments(tx, {
    contractId,
    day: getPaymentDay(contract, lastDay),
    owed: countOwed(lines, contract),
  });

  if (isLast) {
    await endPayments(tx, { contractId, hasMonths: false, lastDay });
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

    if (count > 0) {
      await closePeriod(tx, period);
      await askForMonth(tx, period);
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
