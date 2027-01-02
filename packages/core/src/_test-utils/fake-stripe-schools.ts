import { randomUUID } from "node:crypto";
import {
  type Row,
  change,
  get as getRow,
  type makeInsert,
  type makeRows,
} from "./fake-stripe-rows";

type Price = {
  currency: string;
  currency_options: Record<string, { unit_amount: number }>;
  id: string;
  lookup_key: string | null;
  unit_amount: number;
};

type FindPrice = (id: string) => Price;

/** A month of one student in each currency, by the key a school's plan is found with. None is what we charge. */
const SCHOOL_AMOUNTS = {
  schools_lessons_monthly: { brl: 1100, usd: 700 },
  schools_school_monthly: { brl: 400, usd: 300 },
};

type SubscriptionPreview = {
  subscription: string;
  subscription_details: { items: [{ price: string; quantity: number }] };
};

type PlanRow = { currency: string; items: { data: [{ price: Price; quantity: number }] } };

const MONTH = 2_592_000;

type SchoolCheckout = Row & {
  currency: string;
  customer: string;
  line_items: [{ price: string; quantity: number }];
  subscription_data: { metadata: Record<string, string>; trial_end?: number };
};

function readPaid(row: Row, find: FindPrice) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What `openCheckout` sent.
  const { currency, customer, line_items: lines, subscription_data: data } = row as SchoolCheckout;
  const [{ price: priceId, quantity }] = lines;
  const price = find(priceId);
  const start = Math.floor(Date.now() / 1000);
  const amount = toAmount({ currency, price, quantity });
  const isTrial = data.trial_end !== undefined;
  const end = data.trial_end ?? start + MONTH;

  const payment = {
    amount_paid: amount,
    payment: { payment_intent: `pi_${randomUUID()}` },
    status: "paid",
  };

  return {
    end,
    invoice: {
      currency,
      customer,
      payments: { data: isTrial ? [] : [payment] },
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
            current_period_end: end,
            current_period_start: start,
            id: `si_${randomUUID()}`,
            price,
            quantity,
          },
        ],
      },
      metadata: data.metadata,
      start_date: start,
      status: isTrial ? "trialing" : "active",
    },
  };
}

/** Without a price, the line keeps the one it has. */
type NewLine = { price?: string; quantity: number };

/** What schools pay, which somebody can change in Stripe's dashboard, and the plans they buy with it. */
export function makeSchoolPlans({
  insert,
  periodEnds,
  rows,
}: {
  insert: ReturnType<typeof makeInsert>["insert"];
  periodEnds: Map<string, number>;
  rows: ReturnType<typeof makeRows>;
}) {
  const prices: Price[] = [];

  /** A new price takes its key over, and the old one stays for whoever pays it. */
  function sell(
    lookupKey: keyof typeof SCHOOL_AMOUNTS,
    amounts: { usd: number } & Record<string, number>,
  ) {
    for (const price of prices) {
      price.lookup_key = price.lookup_key === lookupKey ? null : price.lookup_key;
    }

    prices.push({
      currency: "usd",
      currency_options: Object.fromEntries(
        Object.entries(amounts).map(([currency, amount]) => [currency, { unit_amount: amount }]),
      ),
      id: `price_${randomUUID()}`,
      lookup_key: lookupKey,
      unit_amount: amounts.usd,
    });
  }

  sell("schools_school_monthly", SCHOOL_AMOUNTS.schools_school_monthly);
  sell("schools_lessons_monthly", SCHOOL_AMOUNTS.schools_lessons_monthly);

  const get: FindPrice = (id) => {
    const price = prices.find((one) => one.id === id);

    if (!price) {
      throw new Error(`Stripe has no ${id}`);
    }

    return structuredClone(price);
  };

  const list = (keys: readonly string[]) =>
    structuredClone(prices.filter(({ lookup_key: key }) => key !== null && keys.includes(key)));

  /** What changing to another line costs on the month's first day. */
  const createPreview = async ({
    subscription,
    subscription_details: { items },
  }: SubscriptionPreview) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What a paid checkout wrote.
    const { currency, items: own } = getRow(rows.subscriptions, subscription) as Row & PlanRow;
    const [now] = own.data;
    const [{ price, quantity }] = items;
    const next = toAmount({ currency, price: get(price), quantity });
    return { amount_due: next - toAmount({ currency, ...now }) };
  };

  /** The one line a school's plan has, as an update leaves it. */
  function toItems(row: Row, sent: unknown) {
    if (!Array.isArray(sent)) {
      return {};
    }

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What a paid checkout wrote, and what we sent.
    const [own, [line]] = [row.items as PlanRow["items"], sent as [NewLine]];
    const { price, quantity } = line;

    return { items: { data: [{ ...own.data[0], quantity, ...(price && { price: get(price) }) }] } };
  }

  /** What Stripe makes once a school's checkout is paid. */
  function payCheckout(id: string): string {
    const { end, ...paid } = readPaid(getRow(rows.checkouts, id), get);
    const invoice = insert(rows.invoices, paid.invoice);
    const made = insert(rows.subscriptions, { ...paid.subscription, latest_invoice: invoice.id });
    change(rows.checkouts, id, { status: "complete", subscription: made.id });
    periodEnds.set(made.id, end);
    return made.id;
  }

  return { createPreview, list, payCheckout, sell, toItems };
}

/** What a line of this price comes to, in a currency it has. */
function toAmount({
  currency,
  price,
  quantity,
}: {
  currency: string;
  price: Price;
  quantity: number;
}): number {
  const option = price.currency_options[currency];

  if (!option) {
    throw new Error(`${price.id} has no ${currency}`);
  }

  return option.unit_amount * quantity;
}
