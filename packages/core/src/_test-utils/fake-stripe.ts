import { randomUUID } from "node:crypto";
import { addMonths, monthsBetween } from "@zoonk/utils/calendar-day";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { makeFailures } from "./fake-stripe-failures";
import { makeInvoiceItems, makeInvoices, toPlanInvoice } from "./fake-stripe-invoices";
import { makePauses } from "./fake-stripe-pauses";
import { COMPANY_PRICE, makePrices } from "./fake-stripe-prices";
import {
  type Row,
  change,
  get,
  makeCheckouts,
  makeCustomers,
  makeInsert,
  makeRefunds,
  makeRows,
  ofCustomer,
  page,
} from "./fake-stripe-rows";
import { makeSchoolPlans } from "./fake-stripe-schools";
import type Stripe from "stripe";

/** Stripe counts each month from the first one, on its own clock: January 31, February 28, March 31. */
const monthAfter = (start: number, months: number) =>
  addMonths(new Date(start * MS_PER_SECOND), months).getTime() / MS_PER_SECOND;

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

const SECONDS_APART = 5;

/** What Stripe does by itself when a month ends or the day somebody chose comes. */
function findTurn(
  { cancel_at: cancelAt, ended_at: endedAt, status }: Row,
  monthEnd: number,
): "cancel" | "renew" | null {
  // Two bought at one press of a test are a second apart, and their months turn together.
  const now = Date.now() / MS_PER_SECOND + SECONDS_APART;

  if (typeof endedAt === "number" || status === "paused") {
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
  aiPriceId,
  customer,
  invoice,
  method,
  organizationId,
  start,
}: {
  aiPriceId?: string;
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
    metadata: { kind: "company", organizationId, ...(aiPriceId && { aiPriceId }) },
    start_date: start,
    status: "active",
  };
}

function makeSubscriptions(
  rows: ReturnType<typeof makeRows>,
  periodEnds: ReadonlyMap<string, number>,
  toItems: ReturnType<typeof makeSchoolPlans>["toItems"],
) {
  return {
    cancel: async (id: string) => {
      if (get(rows.subscriptions, id).ended_at) {
        throw new Error(`No such subscription: '${id}'`);
      }

      return change(rows.subscriptions, id, {
        ended_at: Math.floor(Date.now() / 1000),
        status: "canceled",
      });
    },
    list: ({ customer, status }: { customer: string; status: string }) =>
      page(
        ofCustomer(rows.subscriptions, customer).filter(
          (row) => status === "all" || row.status === status,
        ),
      ),
    retrieve: async (id: string, options?: { expand?: string[] }) => {
      const found = get(rows.subscriptions, id);

      return options?.expand?.some((field) => field.startsWith("latest_invoice"))
        ? { ...found, latest_invoice: get(rows.invoices, String(found.latest_invoice)) }
        : found;
    },
    update: async (id: string, data: Record<string, unknown>) => {
      const row = get(rows.subscriptions, id);
      const { ended_at: endedAt, metadata } = row;

      if (endedAt) {
        throw new Error("A canceled subscription can only update its metadata");
      }

      return change(rows.subscriptions, id, {
        ...data,
        ...toCancelAt(data, periodEnds.get(id)),
        ...toItems(row, data.items),
        metadata: { ...metadata, ...toRecord(data.metadata) },
      });
    },
  };
}

/** Stripe's side of billing: what it accepted stays, and a repeated key gets the same answer. */
export function createFakeStripe() {
  const rows = makeRows();
  const periodEnds = new Map<string, number>();
  const prices = makePrices();
  const { forgetKeys, insert } = makeInsert();

  const schools = makeSchoolPlans({ insert, periodEnds, rows });

  const { events, ...pauses } = makePauses({ insert, monthAfter, periodEnds, rows });

  const client = {
    billingPortal,
    checkout: makeCheckouts(rows.checkouts, insert),
    customers: makeCustomers(rows.customers, insert),
    events,
    invoiceItems: makeInvoiceItems(rows, insert),
    invoices: { ...makeInvoices(rows, insert), createPreview: schools.createPreview },
    ...makeRefunds(rows.refunds, insert),
    prices: {
      ...prices.client,
      list: async (asked: { lookup_keys: string[] }) => {
        const { data } = await prices.client.list(asked);
        return { data: [...data, ...schools.list(asked.lookup_keys)] };
      },
    },
    subscriptions: makeSubscriptions(rows, periodEnds, schools.toItems),
  };

  const { fail, failing } = makeFailures(rows);

  const addInvoice = (customer: string, billingReason: string) =>
    insert(rows.invoices, {
      billing_reason: billingReason,
      customer,
      hosted_invoice_url: `https://invoice.stripe.test/${rows.invoices.length}`,
      payments: { data: [paidNow()] },
      status: "draft",
    });

  /** The month turns: a new period and the renewal's draft, as Stripe leaves them for an hour. */
  function renew(id: string) {
    const start = periodEnds.get(id) ?? 0;

    const {
      billing_cycle_anchor: first,
      customer,
      default_payment_method: method,
    } = get(rows.subscriptions, id);

    const months =
      monthsBetween(new Date(Number(first) * MS_PER_SECOND), new Date(start * MS_PER_SECOND)) + 1;

    const end = monthAfter(Number(first), months);
    const owner = typeof customer === "string" ? customer : "";
    const invoice = addInvoice(owner, "subscription_cycle");

    change(rows.invoices, invoice.id, {
      ...toPlanInvoice({ from: start, to: end }, id),
      default_payment_method: method,
    });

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
    addPaidCheckout: ({
      customer,
      openedAt = new Date(),
      subscription,
    }: {
      customer: string;
      openedAt?: Date;
      subscription: string;
    }) =>
      insert(rows.checkouts, {
        created: Math.floor(openedAt.getTime() / MS_PER_SECOND),
        customer,
        status: "complete",
        subscription,
      }),
    addSubscription({
      aiPriceId,
      customer,
      organizationId,
      startsAt,
    }: {
      /** What its checkout named; one from before checkouts did has none. */
      aiPriceId?: string;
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
          aiPriceId,
          customer,
          invoice,
          // Each is bought with a card of its own.
          method: `pm_${rows.subscriptions.length + 1}`,
          organizationId,
          start,
        }),
      );

      const month = { from: start, to: monthAfter(start, 1) };
      change(rows.invoices, invoice, toPlanInvoice(month, subscription.id));
      periodEnds.set(subscription.id, month.to);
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
    payCheckout: schools.payCheckout,
    prices: { ...prices, sell: schools.sell },
    renew,
    ...pauses,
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
