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

export function makeInvoices(
  { invoices, items }: ReturnType<typeof makeRows>,
  insert: ReturnType<typeof makeInsert>["insert"],
) {
  return {
    create: async (input: Record<string, unknown>, options?: Options) =>
      insert(invoices, { ...input, billing_reason: "manual", status: "draft" }, options),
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
    list: ({ customer, status }: { customer: string; status?: string }) =>
      page(
        ofCustomer(invoices, customer)
          .filter((one) => !status || one.status === status)
          .map((one) => withLines(one, items)),
      ),
    retrieve: async (id: string) => withLines(get(invoices, id), items),
  };
}
