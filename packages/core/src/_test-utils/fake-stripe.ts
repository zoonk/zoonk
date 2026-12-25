import { randomUUID } from "node:crypto";
import { addMonths, monthsBetween } from "@zoonk/utils/calendar-day";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { makeFailures } from "./fake-stripe-failures";
import {
  type Options,
  type Row,
  change,
  get,
  makeCheckouts,
  makeInsert,
  makeRefunds,
  makeRows,
  ofCustomer,
  withLines,
} from "./fake-stripe-rows";
import type Stripe from "stripe";

/** Stripe counts each month from the first one, on its own clock: January 31, February 28, March 31. */
const monthAfter = (start: number, months: number) =>
  addMonths(new Date(start * MS_PER_SECOND), months).getTime() / MS_PER_SECOND;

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

function page<T>(data: T[]) {
  return Object.assign(Promise.resolve({ data }), { autoPagingToArray: async () => data });
}

const prices = { list: async () => ({ data: [COMPANY_PRICE] }) };

const SECONDS_APART = 5;

/** What Stripe does by itself when a month ends or the day somebody chose comes. */
function findTurn(
  { cancel_at: cancelAt, ended_at: endedAt }: Row,
  monthEnd: number,
): "cancel" | "renew" | null {
  // Two bought at one press of a test are a second apart, and their months turn together.
  const now = Date.now() / MS_PER_SECOND + SECONDS_APART;

  if (typeof endedAt === "number") {
    return null;
  }

  if (typeof cancelAt === "number" && cancelAt <= now) {
    return "cancel";
  }

  return monthEnd <= now ? "renew" : null;
}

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

function newSubscription({
  customer,
  invoice,
  method,
  organizationId,
  start,
}: {
  customer: string;
  invoice: string;
  method: string;
  organizationId: string;
  start: number;
}) {
  return {
    billing_cycle_anchor: start,
    cancel_at: null,
    cancel_at_period_end: false,
    canceled_at: null,
    customer,
    default_payment_method: method,
    ended_at: null,
    items: { data: [{ current_period_end: monthAfter(start, 1), current_period_start: start }] },
    latest_invoice: invoice,
    metadata: { kind: "company", organizationId },
    start_date: start,
    status: "active",
  };
}

/** Stripe's side of company billing: what it accepted stays, and a repeated key gets the same answer. */
export function createFakeStripe() {
  const rows = makeRows();
  const periodEnds = new Map<string, number>();
  const { forgetKeys, insert } = makeInsert();

  const client = {
    billingPortal,
    checkout: makeCheckouts(rows.checkouts, insert),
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
      finalizeInvoice: async (id: string, input: Record<string, unknown> = {}) => {
        if (get(rows.invoices, id).status !== "draft") {
          throw new Error("This invoice is not a draft and cannot be finalized again.");
        }

        return change(rows.invoices, id, { ...input, status: "open" });
      },
      list: ({ customer }: { customer: string }) =>
        page(ofCustomer(rows.invoices, customer).map((one) => withLines(one, rows.items))),
      retrieve: async (id: string) => withLines(get(rows.invoices, id), rows.items),
    },
    ...makeRefunds(rows.refunds, insert),
    prices,
    subscriptions: {
      cancel: async (id: string) => {
        if (get(rows.subscriptions, id).ended_at) {
          throw new Error(`No such subscription: '${id}'`);
        }

        return change(rows.subscriptions, id, {
          ended_at: Math.floor(Date.now() / 1000),
          status: "canceled",
        });
      },
      list: async ({ customer, status }: { customer: string; status: string }) => ({
        data: ofCustomer(rows.subscriptions, customer).filter(
          (row) => status === "all" || row.status === status,
        ),
      }),
      retrieve: async (id: string, options?: { expand?: string[] }) => {
        const found = get(rows.subscriptions, id);

        return options?.expand?.includes("latest_invoice")
          ? { ...found, latest_invoice: get(rows.invoices, String(found.latest_invoice)) }
          : found;
      },
      update: async (id: string, data: Record<string, unknown>) => {
        const { ended_at: endedAt, metadata } = get(rows.subscriptions, id);

        if (endedAt) {
          throw new Error("A canceled subscription can only update its metadata");
        }

        return change(rows.subscriptions, id, {
          ...data,
          ...toCancelAt(data, periodEnds.get(id)),
          metadata: { ...metadata, ...toRecord(data.metadata) },
        });
      },
    },
  };

  const { fail, failing } = makeFailures(rows);

  const addInvoice = (customer: string, billingReason: string) =>
    insert(rows.invoices, {
      billing_reason: billingReason,
      customer,
      payments: { data: [paidNow()] },
      status: "draft",
    });

  /** The month turns: a new period and the renewal's draft, as Stripe leaves them for an hour. */
  function renew(id: string) {
    const start = periodEnds.get(id) ?? 0;

    const {
      customer,
      default_payment_method: method,
      start_date: first,
    } = get(rows.subscriptions, id);

    const months =
      monthsBetween(new Date(Number(first) * MS_PER_SECOND), new Date(start * MS_PER_SECOND)) + 1;

    const end = monthAfter(Number(first), months);
    const owner = typeof customer === "string" ? customer : "";
    const invoice = addInvoice(owner, "subscription_cycle");
    change(rows.invoices, invoice.id, { default_payment_method: method });
    periodEnds.set(id, end);

    change(rows.subscriptions, id, {
      items: { data: [{ current_period_end: end, current_period_start: start }] },
      latest_invoice: invoice.id,
    });

    return invoice;
  }

  /** True when it did something. */
  function turnClock(id: string): boolean {
    const subscription = get(rows.subscriptions, id);
    const turn = findTurn(subscription, periodEnds.get(id) ?? 0);

    if (turn === "cancel") {
      change(rows.subscriptions, id, { ended_at: subscription.cancel_at, status: "canceled" });
    } else if (turn === "renew") {
      renew(id);
    }

    return turn !== null;
  }

  return {
    /** One on a page that was open since before anything here changed, and that nobody expired in time. */
    addPaidCheckout: ({ customer, subscription }: { customer: string; subscription: string }) =>
      insert(rows.checkouts, { customer, status: "complete", subscription }),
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
      const { id: invoice } = addInvoice(customer, "subscription_create");
      change(rows.invoices, invoice, { status: "paid", status_transitions: { paid_at: start } });

      const subscription = insert(
        rows.subscriptions,
        newSubscription({
          customer,
          invoice,
          // Each is bought with a card of its own.
          method: `pm_${rows.subscriptions.length + 1}`,
          organizationId,
          start,
        }),
      );

      periodEnds.set(subscription.id, monthAfter(start, 1));
      return subscription;
    },
    client: {
      ...client,
      checkout: { sessions: failing(client.checkout.sessions) },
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
    turnClock,
  };
}

/** Only what the handler reads of an event: which subscription it names. */
export function companyEvent(
  object: "checkout.session" | "invoice" | "subscription",
  subscription: string,
): Stripe.Event {
  const details = { parent: { subscription_details: { subscription } }, subscription };
  const id = object === "invoice" ? undefined : subscription;
  const event = { data: { object: { ...details, id, object } } };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The handler reads the object fresh from Stripe, so an event needs nothing else.
  return event as unknown as Stripe.Event;
}

/** One of ours, for the last bill of a plan that ended, names no plan. */
export function ownInvoiceEvent(id: string): Stripe.Event {
  const event = { data: { object: { id, object: "invoice", parent: null } } };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same.
  return event as unknown as Stripe.Event;
}
