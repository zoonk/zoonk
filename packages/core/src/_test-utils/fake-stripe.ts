import { randomUUID } from "node:crypto";
import { type FindPrice, type SubscriptionPreview, createPrices, toAmount } from "./fake-prices";
import type Stripe from "stripe";

type Row = Record<string, unknown> & { id: string; metadata: Record<string, string> };
type Options = { idempotencyKey?: string };

const MONTH = 2_592_000;

const COMPANY_PRICE = {
  currency: "usd",
  id: "price_company",
  recurring: { interval: "month", interval_count: 1 },
  unit_amount: 4900,
};

/** A payment of an invoice that just succeeded. */
export function paidNow(amount = COMPANY_PRICE.unit_amount) {
  return {
    amount_paid: amount,
    payment: { payment_intent: `pi_${randomUUID()}` },
    status: "paid",
    status_transitions: { paid_at: Date.now() / 1000 },
  };
}

function sumRefunds(refunds: readonly Row[], paymentIntent: string): number {
  return refunds
    .filter((refund) => refund.payment_intent === paymentIntent)
    .reduce((sum, refund) => sum + Number(refund.amount), 0);
}

/** Without a price, the line keeps the one it has. */
type NewLine = { price?: string; quantity: number };

type SubscriptionUpdate = Record<string, unknown> & {
  items?: NewLine[];
  metadata?: Record<string, string>;
};

function toLine({ price, quantity }: NewLine, find: FindPrice) {
  return { ...(price && { price: find(price) }), quantity };
}

function getLine(row: Row): Record<string, unknown> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What `addSubscription` wrote.
  return (row.items as { data: Record<string, unknown>[] }).data[0] ?? {};
}

function page<T>(data: T[]) {
  return Object.assign(Promise.resolve({ data }), { autoPagingToArray: async () => data });
}

type SchoolCheckout = Row & {
  currency: string;
  customer: string;
  line_items: [{ price: string; quantity: number }];
  subscription_data: { metadata: Record<string, string>; trial_end?: number };
};

function toCompanyPlan({
  customer,
  organizationId,
  start,
}: {
  customer: string;
  organizationId: string;
  start: number;
}) {
  return {
    cancel_at: null,
    cancel_at_period_end: false,
    canceled_at: null,
    customer,
    ended_at: null,
    items: { data: [{ current_period_end: start + MONTH, current_period_start: start }] },
    metadata: { kind: "company", organizationId },
    status: "active",
  };
}

function readUpdate(row: Row, { items, ...data }: SubscriptionUpdate, find: FindPrice) {
  const [line] = items ?? [];

  return {
    ...data,
    items: line ? { data: [{ ...getLine(row), ...toLine(line, find) }] } : row.items,
    metadata: { ...row.metadata, ...data.metadata },
  };
}

function readPaid(row: Row, find: FindPrice) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What `openCheckout` sent.
  const { currency, customer, line_items: lines, subscription_data: data } = row as SchoolCheckout;
  const [{ price: priceId, quantity }] = lines;
  const price = find(priceId);
  const start = Math.floor(Date.now() / 1000);
  const amount = toAmount({ currency, price, quantity });
  const isTrial = data.trial_end !== undefined;

  return {
    invoice: {
      currency,
      customer,
      payments: { data: isTrial ? [] : [paidNow(amount)] },
      status: "paid",
      total: isTrial ? 0 : amount,
    },
    subscription: {
      cancel_at: null,
      cancel_at_period_end: false,
      canceled_at: null,
      currency,
      customer,
      ended_at: null,
      items: {
        data: [
          {
            current_period_end: data.trial_end ?? start + MONTH,
            current_period_start: start,
            id: `si_${randomUUID()}`,
            price,
            quantity,
          },
        ],
      },
      metadata: data.metadata,
      status: isTrial ? "trialing" : "active",
    },
  };
}

/** Rows as Stripe keeps them: what it accepted stays, and a repeated key gets the same answer. */
function createRows() {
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

  function get(list: Row[], id: string): Row {
    const row = list.find((entry) => entry.id === id);

    if (!row) {
      throw new Error(`Stripe has no ${id}`);
    }

    return structuredClone(row);
  }

  function change(list: Row[], id: string, data: Record<string, unknown>): Row {
    Object.assign(list.find((entry) => entry.id === id) ?? {}, data);
    return get(list, id);
  }

  const ofCustomer = (list: Row[], customer?: string) =>
    structuredClone(list.filter((row) => !customer || row.customer === customer));

  return { change, forgetKeys: () => answers.clear(), get, insert, ofCustomer };
}

/** Stripe's side of company and school billing. */
export function createFakeStripe() {
  const rows = {
    checkouts: [] as Row[],
    customers: [] as Row[],
    invoices: [] as Row[],
    items: [] as Row[],
    products: [] as Row[],
    refunds: [] as Row[],
    subscriptions: [] as Row[],
  };

  const { change, forgetKeys, get, insert, ofCustomer } = createRows();
  const periodEnds = new Map<string, number>();
  const prices = createPrices();

  const client = {
    checkout: {
      sessions: {
        create: async (input: Record<string, unknown>, options?: Options) =>
          insert(
            rows.checkouts,
            { ...input, status: "open", url: `https://checkout.stripe.test/${randomUUID()}` },
            options,
          ),
        expire: async (id: string) => change(rows.checkouts, id, { status: "expired" }),
        list: async ({ customer }: { customer: string }) => ({
          data: ofCustomer(rows.checkouts, customer).toReversed().slice(0, 1),
        }),
      },
    },
    customers: {
      create: async (input: Record<string, unknown>, options?: Options) =>
        insert(rows.customers, input, options),
      retrieve: async (id: string) => get(rows.customers, id),
    },
    invoiceItems: {
      create: async (input: Record<string, unknown> & { invoice: string }, options?: Options) => {
        if (get(rows.invoices, input.invoice).status !== "draft") {
          throw new Error("This invoice is no longer editable");
        }

        return insert(rows.items, input, options);
      },
      list: ({ customer }: { customer: string }) => page(ofCustomer(rows.items, customer)),
    },
    invoices: {
      create: async (input: Record<string, unknown>, options?: Options) =>
        insert(rows.invoices, { ...input, billing_reason: "manual", status: "draft" }, options),
      /** The whole difference, as on the month's first day. */
      createPreview: async (input: SubscriptionPreview) => ({
        amount_due: prices.compare(get(rows.subscriptions, input.subscription), input),
      }),
      finalizeInvoice: async (id: string, input: Record<string, unknown> = {}) =>
        change(rows.invoices, id, { ...input, status: "open" }),
      list: ({ customer }: { customer: string }) => page(ofCustomer(rows.invoices, customer)),
      retrieve: async (id: string) => ({
        ...get(rows.invoices, id),
        lines: { data: rows.items.filter((item) => item.invoice === id) },
      }),
      voidInvoice: async (id: string) => change(rows.invoices, id, { status: "void" }),
    },
    paymentIntents: {
      retrieve: async (id: string) => ({
        latest_charge: { amount_refunded: sumRefunds(rows.refunds, id) },
      }),
    },
    prices: {
      list: async ({ lookup_keys: keys }: { lookup_keys: string[] }) => {
        const own = prices.list(keys);
        return { data: own.length > 0 ? own : [COMPANY_PRICE] };
      },
    },
    products: {
      create: async (input: Record<string, unknown>, options?: Options) =>
        insert(rows.products, input, options),
    },
    refunds: {
      create: async (input: Record<string, unknown>, options?: Options) =>
        insert(rows.refunds, input, options),
    },
    subscriptions: {
      cancel: async (id: string) =>
        change(rows.subscriptions, id, { ended_at: Date.now() / 1000, status: "canceled" }),
      list: async ({ customer, status }: { customer: string; status: string }) => ({
        data: ofCustomer(rows.subscriptions, customer).filter(
          (row) => status === "all" || row.status === status,
        ),
      }),
      retrieve: async (id: string, options?: { expand?: string[] }) => {
        const row = get(rows.subscriptions, id);

        return options?.expand && typeof row.latest_invoice === "string"
          ? { ...row, latest_invoice: get(rows.invoices, row.latest_invoice) }
          : row;
      },
      update: async (id: string, data: SubscriptionUpdate) =>
        change(rows.subscriptions, id, readUpdate(get(rows.subscriptions, id), data, prices.get)),
    },
  };

  function addInvoice(customer: string, billingReason: string) {
    return insert(rows.invoices, {
      billing_reason: billingReason,
      customer,
      payments: { data: [paidNow()] },
      status: "draft",
    });
  }

  return {
    addSubscription({
      customer,
      organizationId,
      startsAt,
    }: {
      customer: string;
      organizationId: string;
      startsAt: Date;
    }) {
      const start = Math.floor(startsAt.getTime() / 1000);

      const subscription = insert(rows.subscriptions, {
        ...toCompanyPlan({ customer, organizationId, start }),
        latest_invoice: addInvoice(customer, "subscription_create").id,
      });

      periodEnds.set(subscription.id, start + MONTH);
      return subscription;
    },
    client,
    forgetKeys,
    /** What Stripe makes once a school's checkout is paid. */
    payCheckout: (id: string) => {
      const paid = readPaid(get(rows.checkouts, id), prices.get);
      const invoice = insert(rows.invoices, paid.invoice);
      const made = insert(rows.subscriptions, { ...paid.subscription, latest_invoice: invoice.id });
      change(rows.checkouts, id, { status: "complete", subscription: made.id });
      return made.id;
    },
    /** The month turns: a new period and the renewal's draft, as Stripe leaves them for an hour. */
    renew(id: string) {
      const start = periodEnds.get(id) ?? 0;
      const { customer } = get(rows.subscriptions, id);
      const owner = typeof customer === "string" ? customer : "";
      const invoice = addInvoice(owner, "subscription_cycle");
      periodEnds.set(id, start + MONTH);

      change(rows.subscriptions, id, {
        items: { data: [{ current_period_end: start + MONTH, current_period_start: start }] },
        latest_invoice: invoice.id,
      });

      return invoice;
    },
    rows,
    sell: prices.sell,
    set: (list: keyof typeof rows, id: string, data: Record<string, unknown>) =>
      change(rows[list], id, data),
  };
}

/** Only what the handler reads of an event: which subscription it names. */
export function companyEvent(
  object: "checkout.session" | "invoice" | "subscription",
  subscription: string,
): Stripe.Event {
  const details = { parent: { subscription_details: { subscription } }, subscription };
  const event = { data: { object: { ...details, id: subscription, object } } };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The handler reads the object fresh from Stripe, so an event needs nothing else.
  return event as unknown as Stripe.Event;
}
