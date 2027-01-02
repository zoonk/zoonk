import { db } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { type createFakeStripe } from "../../_test-utils/fake-stripe";
import { readBillLines } from "../../brands/billing/_utils/bill-lines";
import { countAiOwed } from "../../companies/money/count-ai-owed";
import { readContracts } from "../../contracts/read-contracts";

const periodSchema = z.object({ end: z.number(), start: z.number() });

/** What the company was ever asked for: each contract's payments, and every line on an invoice of its card. */
export async function readAsked({
  fake,
  given,
  organizationId,
  timeZone,
}: {
  fake: ReturnType<typeof createFakeStripe>;
  given: ReadonlyMap<string, string>;
  organizationId: string;
  timeZone: string;
}) {
  const toDay = (seconds: number) =>
    toIsoDay(getDateInTimeZone({ date: new Date(seconds * MS_PER_SECOND), timeZone }));

  const nameOf = new Map([...given].map(([name, id]) => [id, name]));

  const contracts = await readContracts({
    now: new Date(),
    organizationIds: [organizationId],
    product: "teams",
  });

  return {
    card: fake.rows.items.map(({ amount, invoice, metadata, period }) => {
      const { end, start } = periodSchema.parse(period);
      const bill = fake.rows.invoices.find(({ id }) => id === invoice);

      return {
        cents: Number(amount),
        from: toDay(start),
        kind: metadata.charge,
        // Which card is asked for it.
        method: String(bill?.default_payment_method),
        to: toDay(end),
      };
    }),
    payments: contracts
      .flatMap(({ id, payments }) =>
        payments.map(({ amount, dueOn, id: paymentId, kind, mayBePaid, paidOn }) => ({
          cents: amount,
          contract: nameOf.get(id) ?? "",
          dueOn: toIsoDay(dueOn),
          id: paymentId,
          kind,
          mayBePaid,
          paidOn: paidOn && toIsoDay(paidOn),
        })),
      )
      .toSorted(
        (one, other) =>
          one.dueOn.localeCompare(other.dueOn) ||
          one.contract.localeCompare(other.contract) ||
          one.kind.localeCompare(other.kind),
      ),
  };
}

/** What the ledger says each way of paying owes for its months: people, and AI that isn't inside a price. */
export async function readLedger(organizationId: string) {
  const periods = await db.query.brandPeriods.findMany({
    where: { organizationId },
    with: { subscription: { columns: { provider: true } } },
  });

  const contracts = await readContracts({
    now: new Date(),
    organizationIds: [organizationId],
    product: "teams",
  });

  const owed = await Promise.all(
    periods.map(async (period) => {
      const { provider } = period.subscription;

      const contract =
        contracts.find(({ subscriptionId }) => subscriptionId === period.subscriptionId) ?? null;

      const lines = await readBillLines(db, period);
      const ofKind = (kind: string) => lines.find((line) => line.kind === kind)?.cents ?? 0;
      return { cents: ofKind("people") + countAiOwed(ofKind("ai"), contract), provider };
    }),
  );

  const sumOf = (by: string) =>
    owed.filter(({ provider }) => provider === by).reduce((sum, { cents }) => sum + cents, 0);

  return { card: sumOf("stripe"), contracts: sumOf("zoonk") };
}
