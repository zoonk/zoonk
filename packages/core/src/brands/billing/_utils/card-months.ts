import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { type BrandPeriod, type TransactionClient, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { addMissedPauses } from "../../../companies/money/card-pause";
import { readCardPrice, readNewestRate } from "../../../companies/money/month-money";
import { type Card } from "../../../contracts/card";
import { readBillTerms } from "./bill-terms";
import { readInvoiceLines } from "./company-invoices";

const READ_AT_MOST = 1000;

type Month = Pick<BrandPeriod, "endsAt" | "startsAt">;

/**
 * Every month Stripe ever began, whole, as its own invoice says: each has one, also when it costs nothing. The plan
 * itself only knows the month it's in, which a pause cuts short, and the last day its months were moved to.
 */
async function listStripeMonths(
  subscription: string,
  { periodEnd, periodStart }: Pick<Card, "periodEnd" | "periodStart">,
): Promise<Month[]> {
  const invoices = await stripeClient.invoices
    .list({ subscription })
    .autoPagingToArray({ limit: READ_AT_MOST });

  const lines = await Promise.all(invoices.map((invoice) => readInvoiceLines(invoice)));

  const months = lines
    .flat()
    .filter(({ parent }) => parent?.subscription_item_details?.proration === false)
    .map(({ period }) => ({ endsAt: toDate(period.end), startsAt: toDate(period.start) }));

  const now = periodStart && periodEnd ? [{ endsAt: periodEnd, startsAt: periodStart }] : [];

  // What an invoice says of a month comes last, so it's what stays.
  const byStart = new Map([...now, ...months].map((month) => [month.startsAt.getTime(), month]));
  return [...byStart.values()].toSorted((a, b) => Number(a.startsAt) - Number(b.startsAt));
}

/** Each time our team paused it in Stripe since then and resumed it. Stripe keeps what happened for 30 days. */
async function listStripePauses(
  subscription: string,
  since: Date,
): Promise<{ from: Date; to: Date }[]> {
  const events = await stripeClient.events
    .list({
      created: { gte: Math.floor(since.getTime() / 1000) },
      types: ["customer.subscription.paused", "customer.subscription.resumed"],
    })
    .autoPagingToArray({ limit: READ_AT_MOST });

  const own = events
    .filter(({ data: { object } }) => "id" in object && object.id === subscription)
    .toReversed();

  return own.flatMap(({ created, type }, index) => {
    const next = own[index + 1];

    return type === "customer.subscription.paused" && next?.type === "customer.subscription.resumed"
      ? [{ from: toDate(created), to: toDate(next.created) }]
      : [];
  });
}

/**
 * Every month a Teams company's card had up to its last day here, whenever the news of each comes: before midnight or
 * after it, once or twice, before what comes next took its place or after. Several can have passed, and our team can
 * have paused it and moved its months in between, so the ones we don't have come from Stripe's own past.
 */
export async function openCardMonths(
  tx: TransactionClient,
  {
    card,
    currency,
    personCents: agreed,
    subscription,
  }: {
    card: Card;
    /** The card's own: a contract can have fixed another one for the company since its page was opened. */
    currency: string;
    personCents?: number;
    /** Stripe's id of it. */
    subscription: string;
  },
): Promise<void> {
  const { endsAt: cardEndsAt, id: subscriptionId, referenceId: organizationId, stopsOn } = card;

  const newest = await tx.query.brandPeriods.findFirst({
    columns: { startsAt: true },
    orderBy: { startsAt: "desc" },
    where: { subscriptionId },
  });

  // It gave nobody anything before its days were over.
  if (newest ? newest.startsAt.getTime() === card.periodStart?.getTime() : card.isOver) {
    return;
  }

  const { timeZone } = await readBillTerms(tx, organizationId);
  const months = await listStripeMonths(subscription, card);

  const missing = months
    .filter(({ endsAt, startsAt }) =>
      newest ? startsAt > newest.startsAt : !card.startedAt || endsAt > card.startedAt,
    )
    .filter(
      ({ startsAt }) => !stopsOn || getDateInTimeZone({ date: startsAt, timeZone }) <= stopsOn,
    )
    // One that Stripe began before it heard that the company had closed.
    .filter(({ startsAt }) => !cardEndsAt || startsAt < cardEndsAt);

  const [first] = missing;

  if (!first) {
    return;
  }

  const [usdRate, personCents, pauses] = await Promise.all([
    readNewestRate(tx, currency),
    readCardPrice(tx, { agreed, subscriptionId }),
    listStripePauses(subscription, (newest ?? first).startsAt),
  ]);

  await tx
    .insert(tables.brandPeriods)
    .values(
      missing.map((month) => ({
        ...month,
        currency,
        organizationId,
        personCents,
        subscriptionId,
        usdRate,
      })),
    )
    .onConflictDoNothing();

  await addMissedPauses(tx, { missed: pauses, subscriptionId });
}
