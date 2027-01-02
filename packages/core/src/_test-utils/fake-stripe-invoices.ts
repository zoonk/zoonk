import { MS_PER_SECOND } from "@zoonk/utils/date";
import {
  type Options,
  change,
  get,
  type makeInsert,
  type makeRows,
  ofCustomer,
  page,
  withLines,
} from "./fake-stripe-rows";

type Month = { from: number; to: number };

/** Each month of a plan has an invoice of its own, which says its days, also when it costs nothing. */
export const toPlanInvoice = ({ from, to }: Month, subscription?: string) => ({
  parent: { subscription_details: { subscription } },
  planLines: [
    {
      metadata: {},
      parent: { subscription_item_details: { proration: false } },
      period: { end: to, start: from },
    },
  ],
  subscription,
});

type Listed = {
  created?: { gte: number };
  customer?: string;
  status?: string;
  subscription?: string;
};

export function makeInvoices(
  { invoices, items }: ReturnType<typeof makeRows>,
  insert: ReturnType<typeof makeInsert>["insert"],
) {
  return {
    create: async (input: Record<string, unknown>, options?: Options) =>
      insert(
        invoices,
        {
          ...input,
          billing_reason: "manual",
          hosted_invoice_url: `https://invoice.stripe.test/${invoices.length}`,
          status: "draft",
        },
        options,
      ),
    finalizeInvoice: async (id: string, input: Record<string, unknown> = {}) => {
      if (get(invoices, id).status !== "draft") {
        throw new Error("This invoice is not a draft and cannot be finalized again.");
      }

      return change(invoices, id, {
        ...input,
        status: "open",
        status_transitions: { finalized_at: Math.floor(Date.now() / MS_PER_SECOND) },
      });
    },
    // The newest first, as Stripe has them.
    list: ({ created, customer, status, subscription }: Listed) =>
      page(
        ofCustomer(invoices, customer)
          .filter((one) => !status || one.status === status)
          .filter((one) => !subscription || one.subscription === subscription)
          .filter((one) => !created || Number(one.created) >= created.gte)
          .toReversed()
          .map((one) => withLines(one, items)),
      ),
    retrieve: async (id: string) => withLines(get(invoices, id), items),
    voidInvoice: async (id: string) => change(invoices, id, { status: "void" }),
  };
}

export function makeInvoiceItems(
  { invoices, items }: ReturnType<typeof makeRows>,
  insert: ReturnType<typeof makeInsert>["insert"],
) {
  return {
    create: async (input: Record<string, unknown> & { invoice: string }, options?: Options) => {
      if (get(invoices, input.invoice).status !== "draft") {
        throw new Error("This invoice is no longer editable");
      }

      return insert(items, input, options);
    },
    list: ({ customer }: { customer: string }) => page(ofCustomer(items, customer)),
  };
}
