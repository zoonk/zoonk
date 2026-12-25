import { randomUUID } from "node:crypto";

export type Row = Record<string, unknown> & { id: string; metadata: Record<string, string> };
export type Options = { idempotencyKey?: string };

function sumRefunds(refunds: readonly Row[], paymentIntent: string): number {
  return refunds
    .filter((refund) => refund.payment_intent === paymentIntent)
    .reduce((sum, refund) => sum + Number(refund.amount), 0);
}

export function get(list: Row[], id: string): Row {
  const row = list.find((entry) => entry.id === id);

  if (!row) {
    throw new Error(`Stripe has no ${id}`);
  }

  return structuredClone(row);
}

export function change(list: Row[], id: string, data: Record<string, unknown>): Row {
  Object.assign(list.find((entry) => entry.id === id) ?? {}, data);
  return get(list, id);
}

/** Its plan's own month, which costs nothing, and what we added to it. */
export function withLines(invoice: Row, items: readonly Row[]) {
  const added = items.filter((item) => item.invoice === invoice.id);
  const own: unknown[] = Array.isArray(invoice.planLines) ? invoice.planLines : [];

  return {
    attempt_count: 0,
    total: added.reduce((sum, { amount }) => sum + Number(amount), 0),
    ...invoice,
    lines: { data: [...own, ...added] },
  };
}

export const ofCustomer = (list: Row[], customer?: string) =>
  structuredClone(list.filter((row) => !customer || row.customer === customer));

export function page<T>(data: T[]) {
  return Object.assign(Promise.resolve({ data }), { autoPagingToArray: async () => data });
}

export function makeRows() {
  return {
    checkouts: [] as Row[],
    customers: [] as Row[],
    events: [] as Row[],
    invoices: [] as Row[],
    items: [] as Row[],
    refunds: [] as Row[],
    subscriptions: [] as Row[],
  };
}

export function makeInsert() {
  const answers = new Map<string, Row>();

  function insert(list: Row[], row: Record<string, unknown>, options?: Options): Row {
    const known = options?.idempotencyKey && answers.get(options.idempotencyKey);

    if (known) {
      return known;
    }

    const saved = { created: Date.now() / 1000, metadata: {}, ...row, id: `fake_${randomUUID()}` };
    list.push(saved);

    if (options?.idempotencyKey) {
      answers.set(options.idempotencyKey, saved);
    }

    return saved;
  }

  return { forgetKeys: () => answers.clear(), insert };
}

export function makeCheckouts(checkouts: Row[], insert: ReturnType<typeof makeInsert>["insert"]) {
  return {
    sessions: {
      create: async (input: Record<string, unknown>, options?: Options) =>
        insert(
          checkouts,
          { ...input, status: "open", url: `https://checkout.stripe.test/${randomUUID()}` },
          options,
        ),
      expire: async (id: string) => {
        if (get(checkouts, id).status !== "open") {
          throw new Error('Only Checkout Sessions with a status in ["open"] can be expired.');
        }

        return change(checkouts, id, { status: "expired" });
      },
      list: async ({
        customer,
        limit,
        status,
        subscription,
      }: {
        customer?: string;
        limit?: number;
        status?: string;
        subscription?: string;
      }) => ({
        data: ofCustomer(checkouts, customer)
          .filter((one) => !status || one.status === status)
          .filter((one) => !subscription || one.subscription === subscription)
          .toReversed()
          .slice(0, limit),
      }),
      retrieve: async (id: string) => get(checkouts, id),
    },
  };
}

export function makeRefunds(refunds: Row[], insert: ReturnType<typeof makeInsert>["insert"]) {
  return {
    paymentIntents: {
      retrieve: async (id: string) => ({
        latest_charge: { amount_refunded: sumRefunds(refunds, id) },
      }),
    },
    refunds: {
      create: async (input: Record<string, unknown>, options?: Options) =>
        insert(refunds, input, options),
    },
  };
}

export function makeCustomers(customers: Row[], insert: ReturnType<typeof makeInsert>["insert"]) {
  return {
    create: async (input: Record<string, unknown>, options?: Options) =>
      insert(customers, input, options),
    retrieve: async (id: string) =>
      customers.find((one) => one.id === id) ?? { deleted: false, id },
    update: async (id: string, data: Record<string, unknown>) =>
      Object.assign(customers.find((one) => one.id === id) ?? { id }, data),
  };
}
