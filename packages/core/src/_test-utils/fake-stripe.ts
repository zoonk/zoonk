import { randomUUID } from "node:crypto";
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

function toRecord(value: unknown): object {
  return typeof value === "object" && value !== null ? value : {};
}

/** An empty string clears a field, and canceling with the month writes its day too. */
function toCancelAt(
  { cancel_at: cancelAt, cancel_at_period_end: withMonth }: Record<string, unknown>,
  monthEnd: number | undefined,
): Record<string, unknown> {
  if (withMonth === true) {
    return { cancel_at: monthEnd };
  }

  return withMonth === false || cancelAt === "" ? { cancel_at: null } : {};
}

function sumRefunds(refunds: readonly Row[], paymentIntent: string): number {
  return refunds
    .filter((refund) => refund.payment_intent === paymentIntent)
    .reduce((sum, refund) => sum + Number(refund.amount), 0);
}

function page<T>(data: T[]) {
  return Object.assign(Promise.resolve({ data }), { autoPagingToArray: async () => data });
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

const prices = { list: async () => ({ data: [COMPANY_PRICE] }) };

const billingPortal = {
  configurations: {
    list: async () => ({ data: [{ id: "portal", metadata: { kind: "company" } }] }),
  },
  sessions: {
    create: async ({ customer }: { customer: string }) => ({
      url: `https://portal.stripe.test/${customer}`,
    }),
  },
};

function makeRows() {
  return {
    checkouts: [] as Row[],
    customers: [] as Row[],
    invoices: [] as Row[],
    items: [] as Row[],
    refunds: [] as Row[],
    subscriptions: [] as Row[],
  };
}

type Call = (first: never, ...others: never[]) => unknown;

/** Which customer a call is about: it says so, or names something of theirs. */
function findCustomer(rows: ReturnType<typeof makeRows>, asked: unknown): string | null {
  const customer = toRecord(asked);

  if ("customer" in customer && typeof customer.customer === "string") {
    return customer.customer;
  }

  const own = [...rows.subscriptions, ...rows.invoices].find(({ id }) => id === asked);
  return typeof own?.customer === "string" ? own.customer : null;
}

function makeFailures(rows: ReturnType<typeof makeRows>) {
  /** How many more calls about a customer nobody answers. */
  const failures = new Map<string, number>();

  function failing<Calls extends Record<string, Call>>(calls: Calls): Calls {
    return new Proxy(calls, {
      get: (target, name: string) => {
        const call = target[name];

        return (first: never, ...others: never[]) => {
          const customer = findCustomer(rows, first) ?? "";
          const left = failures.get(customer) ?? 0;

          if (left > 0) {
            failures.set(customer, left - 1);
            return Promise.reject(new Error("Stripe is down"));
          }

          return call?.(first, ...others);
        };
      },
    });
  }

  const fail = (customer: string, times: number) => failures.set(customer, times);
  return { fail, failing };
}

function makeInsert() {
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

/** Stripe's side of company billing: what it accepted stays, and a repeated key gets the same answer. */
export function createFakeStripe() {
  const rows = makeRows();

  const periodEnds = new Map<string, number>();
  const { forgetKeys, insert } = makeInsert();

  const client = {
    billingPortal,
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
    prices,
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
        change(rows.subscriptions, id, {
          ...data,
          ...toCancelAt(data, periodEnds.get(id)),
          metadata: { ...get(rows.subscriptions, id).metadata, ...toRecord(data.metadata) },
        }),
    },
  };

  const { fail, failing } = makeFailures(rows);

  function addInvoice(customer: string, billingReason: string) {
    return insert(rows.invoices, {
      billing_reason: billingReason,
      customer,
      payments: { data: [paidNow()] },
      status: "draft",
    });
  }

  /** The month turns: a new period and the renewal's draft, as Stripe leaves them for an hour. */
  function renew(id: string) {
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
        cancel_at: null,
        cancel_at_period_end: false,
        canceled_at: null,
        customer,
        ended_at: null,
        items: { data: [{ current_period_end: start + MONTH, current_period_start: start }] },
        latest_invoice: addInvoice(customer, "subscription_create").id,
        metadata: { kind: "company", organizationId },
        start_date: start,
        status: "active",
      });

      periodEnds.set(subscription.id, start + MONTH);
      return subscription;
    },
    client: {
      ...client,
      invoices: failing(client.invoices),
      subscriptions: failing(client.subscriptions),
    },
    /** The next calls about a customer go unanswered, or none does. */
    fail,
    forgetKeys,
    renew,
    rows,
    set: (list: keyof typeof rows, id: string, data: Record<string, unknown>) =>
      change(rows[list], id, data),
    /** What Stripe does by itself when a month ends or the day somebody chose comes. True when it did. */
    turnClock(id: string): boolean {
      const now = Date.now() / 1000;
      const { cancel_at: cancelAt, ended_at: endedAt } = get(rows.subscriptions, id);

      const isCanceled = typeof cancelAt === "number" && cancelAt <= now;

      if (typeof endedAt === "number" || (!isCanceled && (periodEnds.get(id) ?? 0) > now)) {
        return false;
      }

      if (isCanceled) {
        change(rows.subscriptions, id, { ended_at: cancelAt, status: "canceled" });
      } else {
        renew(id);
      }

      return true;
    },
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
