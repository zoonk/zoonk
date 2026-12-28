import { randomUUID } from "node:crypto";
import Stripe from "stripe";

type Row = Record<string, unknown> & { id: string; metadata: Record<string, string> };
type Options = { idempotencyKey?: string };

const MONTH = 2_592_000;

const COMPANY_PRICE = {
  currency: "usd",
  id: "price_company",
  lookup_key: "company_monthly",
  recurring: { interval: "month", interval_count: 1 },
  unit_amount: 4900,
};

/** Two dollars for each dollar of our AI. */
const AI_PRICE = {
  currency: "usd",
  id: "price_ai",
  lookup_key: "company_ai_usage",
  unit_amount_decimal: Stripe.Decimal.from("200"),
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

function page<T>(data: T[]) {
  return Object.assign(Promise.resolve({ data }), { autoPagingToArray: async () => data });
}

type Plan = {
  /** What its checkout named; one from before checkouts did has none. */
  aiPriceId?: string;
  customer: string;
  organizationId: string;
  startsAt: Date;
};

type FakePrice = Pick<Stripe.Price, "currency" | "id" | "lookup_key"> &
  Partial<Pick<Stripe.Price, "unit_amount" | "unit_amount_decimal">>;

/** Every price there ever was, since one that lost its lookup key can still be read by its ID. */
function createPrices() {
  const all: FakePrice[] = [{ ...COMPANY_PRICE }, { ...AI_PRICE }];

  return {
    client: {
      list: async ({ lookup_keys: keys }: { lookup_keys: string[] }) => ({
        data: all.filter(({ lookup_key: key }) => key !== null && keys.includes(key)),
      }),
      retrieve: async (id: string) => all.find((price) => price.id === id),
    },
    /** Moves the AI price's lookup key to a new price, or off every price. */
    sellAiAt(cents: string | null) {
      for (const price of all.filter((entry) => entry.lookup_key === AI_PRICE.lookup_key)) {
        price.lookup_key = null;
      }

      if (cents !== null) {
        all.push({
          ...AI_PRICE,
          id: `price_${randomUUID()}`,
          unit_amount_decimal: Stripe.Decimal.from(cents),
        });
      }
    },
  };
}

function ofCustomer(list: Row[], customer?: string) {
  return structuredClone(list.filter((row) => !customer || row.customer === customer));
}

/** Stripe's side of company billing: what it accepted stays, and a repeated key gets the same answer. */
export function createFakeStripe() {
  const rows = {
    checkouts: [] as Row[],
    customers: [] as Row[],
    invoices: [] as Row[],
    items: [] as Row[],
    refunds: [] as Row[],
    subscriptions: [] as Row[],
  };

  const prices = createPrices();
  const answers = new Map<string, Row>();
  const periodEnds = new Map<string, number>();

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

  const client = {
    checkout: {
      sessions: {
        create: async (input: Record<string, unknown>, options?: Options) =>
          insert(
            rows.checkouts,
            { ...input, status: "open", url: `https://checkout.stripe.test/${randomUUID()}` },
            options,
          ),
        list: async ({ customer }: { customer: string }) => ({
          data: ofCustomer(rows.checkouts, customer).toReversed().slice(0, 1),
        }),
      },
    },
    customers: {
      create: async (input: Record<string, unknown>, options?: Options) =>
        insert(rows.customers, input, options),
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
      finalizeInvoice: async (id: string, input: Record<string, unknown> = {}) =>
        change(rows.invoices, id, { ...input, status: "open" }),
      list: ({ customer }: { customer: string }) => page(ofCustomer(rows.invoices, customer)),
      retrieve: async (id: string) => ({
        ...get(rows.invoices, id),
        lines: { data: rows.items.filter((item) => item.invoice === id) },
      }),
    },
    paymentIntents: {
      retrieve: async (id: string) => ({
        latest_charge: { amount_refunded: sumRefunds(rows.refunds, id) },
      }),
    },
    prices: prices.client,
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
      retrieve: async (id: string) => get(rows.subscriptions, id),
      update: async (id: string, data: Record<string, unknown>) =>
        change(rows.subscriptions, id, data),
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
    addSubscription({ aiPriceId, customer, organizationId, startsAt }: Plan) {
      const start = Math.floor(startsAt.getTime() / 1000);

      const subscription = insert(rows.subscriptions, {
        cancel_at: null,
        cancel_at_period_end: false,
        canceled_at: null,
        customer,
        ended_at: null,
        items: { data: [{ current_period_end: start + MONTH, current_period_start: start }] },
        latest_invoice: addInvoice(customer, "subscription_create").id,
        metadata: { kind: "company", organizationId, ...(aiPriceId && { aiPriceId }) },
        status: "active",
      });

      periodEnds.set(subscription.id, start + MONTH);
      return subscription;
    },
    client,
    forgetKeys: () => answers.clear(),
    prices,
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
