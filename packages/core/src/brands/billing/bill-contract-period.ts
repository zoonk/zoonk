import "server-only";
import { type BrandPeriod, type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { type BillLine, readBillLines } from "./_utils/bill-lines";
import { closePeriod } from "./_utils/close-period";
import { lockBill } from "./_utils/lock-bill";
import { listContractPeriodsToBill } from "./_utils/periods-to-bill";

type Agreed = { aiInside: boolean | null; aiInsideUpTo: bigint | null; id: string };

/** What the month adds to what was agreed: its people, and the AI that isn't inside the price. */
function countOwed(lines: readonly BillLine[], { aiInside, aiInsideUpTo }: Agreed): bigint {
  const ofKind = (kind: BillLine["kind"]) =>
    BigInt(lines.find((line) => line.kind === kind)?.cents ?? 0);

  const past = ofKind("ai") - (aiInsideUpTo ?? 0n);
  return ofKind("people") + (aiInside === null || past < 0n ? 0n : past);
}

/** The next payment nobody made yet, from the month's last day on. Past the contract's last one, a new one. */
async function addToPayment(
  tx: TransactionClient,
  { contractId, owed, period }: { contractId: string; owed: bigint; period: BrandPeriod },
): Promise<void> {
  const lastDay = toUTCMidnight(new Date(period.endsAt.getTime() - MS_PER_DAY));

  const next = await tx.contractPayment.findFirst({
    orderBy: { dueOn: "asc" },
    where: { contractId, dueOn: { gte: lastDay }, paidOn: null },
  });

  if (next) {
    await tx.contractPayment.update({
      data: { amount: (next.amount ?? 0n) + owed },
      where: { id: next.id },
    });
  } else if (owed > 0n) {
    await tx.contractPayment.create({ data: { amount: owed, contractId, dueOn: lastDay } });
  }
}

/** Closed and added to a payment in one write, so a run that died in the middle adds nothing twice. */
async function billContractPeriod(period: BrandPeriod): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockBill(tx, period.organizationId);

    const { count } = await tx.brandPeriod.updateMany({
      data: { billedAt: new Date() },
      where: { billedAt: null, id: period.id },
    });

    if (count === 0) {
      return;
    }

    await closePeriod(tx, period);

    const contract = await tx.organizationContract.findUnique({
      select: { aiInside: true, aiInsideUpTo: true, id: true },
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
