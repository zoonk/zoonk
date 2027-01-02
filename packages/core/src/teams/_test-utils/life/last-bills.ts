import { MS_PER_SECOND } from "@zoonk/utils/date";
import { ownInvoiceEvent } from "../../../_test-utils/fake-stripe";
import { handleCompanyEvent } from "../../../brands/billing/handle-company-event";
import { type PlanWorld } from "../plan-world";

/** What Stripe does with what's asked for once a card is over. */
export const makeLastBills = (plan: Pick<PlanWorld, "fake">) => ({
  /** What each card that's over was asked for since: the bill, and which of its months are on it. */
  listLastBills: () => {
    const { items, subscriptions } = plan.fake.rows;

    const over = new Set(
      subscriptions
        .filter((one) => one.ended_at !== null)
        .map((one) => String(one.default_payment_method)),
    );

    const lines = items.flatMap(({ amount, invoice, period }) => {
      const bill = plan.fake.rows.invoices.find(({ id }) => id === invoice);
      const method = String(bill?.default_payment_method);

      return bill && over.has(method) && Number(amount) > 0
        ? [{ id: bill.id, month: `${method} ${JSON.stringify(period)}` }]
        : [];
    });

    return [...Map.groupBy(lines, ({ id }) => id)].map(([id, own]) => ({
      id,
      months: [...new Set(own.map(({ month }) => month))],
    }));
  },
  /** Bills that were refused and paid later, whoever heard. */
  paid: new Set<string>(),
  setBill: async (
    id: string,
    { isHeard, state }: { isHeard: boolean; state: Record<string, unknown> },
  ) => {
    plan.fake.set("invoices", id, {
      status_transitions: { finalized_at: Math.floor(Date.now() / MS_PER_SECOND) },
      ...state,
    });

    if (isHeard) {
      await handleCompanyEvent(ownInvoiceEvent(id));
    }
  },
});
