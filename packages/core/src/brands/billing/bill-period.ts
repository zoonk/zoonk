import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { type BrandChargeKind, type BrandPeriod, and, found, not, prisma } from "@zoonk/db";
import { toCents } from "./_utils/bill-amounts";
import { COMPANY_PLAN } from "./_utils/company-plan";
import { lockBill } from "./_utils/lock-bill";
import { findNextPeriod } from "./_utils/period";
import { getHeldLeft } from "./holds";
import type Stripe from "stripe";

const KINDS = ["ai", "lesson"] as const satisfies readonly BrandChargeKind[];

type Line = { cents: number; count: number; kind: BrandChargeKind };

/**
 * Closes a period: nothing is added to it again. Work still running moves to the plan's next one,
 * where its calls are charged, or ends its hold when that was the plan's last. Closing twice changes
 * nothing.
 */
async function closePeriod(period: BrandPeriod): Promise<void> {
  await prisma.transaction(async (tx) => {
    await lockBill(tx, period.organizationId);
    const now = new Date();

    const count = await tx.orm.public.BrandPeriod.where({
      closedAt: null,
      id: period.id,
    }).updateAndCount({ closedAt: now, reservedMicros: 0n });

    if (count === 0) {
      return;
    }

    const next = await findNextPeriod(tx, { now, period });

    const running = await tx.orm.public.BrandHold.where({
      periodId: period.id,
      settledAt: null,
    }).updateAll(next ? { periodId: next.id } : { settledAt: now });

    if (next) {
      await found(
        tx.orm.public.BrandPeriod.where({ id: next.id }).updateAll((current, { fns }) => ({
          reservedMicros: fns.add(
            current.reservedMicros,
            BigInt(running.reduce((sum, hold) => sum + getHeldLeft(hold), 0)),
          ),
        })),
      );
    }
  });
}

/** What the ledger says a closed period owes, in whole cents, rounded down. */
async function readLines(periodId: string): Promise<Line[]> {
  const sums = await prisma.orm.public.BrandCharge.where({ periodId })
    .where((charge) => charge.amountMicros.gt(0))
    .groupBy("kind")
    .aggregate((charges) => ({
      amountMicros: charges.sumBigInt("amountMicros"),
      count: charges.count(),
    }));

  return KINDS.flatMap((kind) => {
    const sum = sums.find((row) => row.kind === kind);
    const cents = toCents(sum?.amountMicros ?? 0n);
    return sum && cents > 0 ? [{ cents, count: sum.count, kind }] : [];
  });
}

function describe({ count, kind }: Line): string {
  return kind === "ai" ? "AI usage" : `Finished lessons (${count})`;
}

type Bill = {
  /** The plan's own card. Null after its owner picks another on Stripe's page, which is the customer's. */
  cardId: string | null;
  customerId: string;
  period: BrandPeriod;
};

/** Stripe forgets an idempotency key after a day, so what it already took is looked up first. */
async function findPosted({
  customerId,
  period,
}: Pick<Bill, "customerId" | "period">): Promise<Stripe.InvoiceItem[]> {
  const items = await stripeClient.invoiceItems
    .list({ created: { gte: Math.floor(period.startsAt.getTime() / 1000) }, customer: customerId })
    .autoPagingToArray({ limit: 1000 });

  return items.filter((item) => item.metadata?.periodId === period.id);
}

async function postLine({
  customerId,
  invoiceId,
  line,
  period,
}: Pick<Bill, "customerId" | "period"> & {
  invoiceId: string;
  line: Line;
}): Promise<Stripe.InvoiceItem> {
  return stripeClient.invoiceItems.create(
    {
      amount: line.cents,
      currency: "usd",
      customer: customerId,
      description: describe(line),
      invoice: invoiceId,
      metadata: {
        charge: line.kind,
        kind: COMPANY_KIND,
        organizationId: period.organizationId,
        periodId: period.id,
      },
      period: {
        end: Math.floor(period.endsAt.getTime() / 1000),
        start: Math.floor(period.startsAt.getTime() / 1000),
      },
    },
    { idempotencyKey: `company-line-${period.id}-${line.kind}` },
  );
}

/**
 * The invoice a period's usage goes on when no renewal can take it: the plan ended, or the renewal
 * was finalized before we heard of it. Stripe leaves it a draft until `sendOwnInvoices`, and one that
 * closed without every line is left as it is, so what's missing gets another. A checkout saves the
 * card on the plan alone, so an invoice outside the plan has to name it or nothing is charged.
 */
async function openOwnInvoice({ cardId, customerId, period }: Bill): Promise<Stripe.Invoice> {
  const invoices = await stripeClient.invoices
    .list({ created: { gte: Math.floor(period.startsAt.getTime() / 1000) }, customer: customerId })
    .autoPagingToArray({ limit: 1000 });

  const own = invoices.filter((invoice) => invoice.metadata?.periodId === period.id);

  return (
    own.find(({ status }) => status === "draft") ??
    stripeClient.invoices.create(
      {
        auto_advance: false,
        collection_method: "charge_automatically",
        currency: "usd",
        customer: customerId,
        ...(cardId && { default_payment_method: cardId }),
        metadata: {
          kind: COMPANY_KIND,
          organizationId: period.organizationId,
          periodId: period.id,
        },
        pending_invoice_items_behavior: "exclude",
      },
      { idempotencyKey: `company-invoice-${period.id}-${own.length}` },
    )
  );
}

function checkPosted({
  items,
  lines,
  period,
}: {
  items: readonly Stripe.InvoiceItem[];
  lines: readonly Line[];
  period: BrandPeriod;
}): void {
  const wrong = lines.find(
    ({ cents, kind }) => items.find((item) => item.metadata?.charge === kind)?.amount !== cents,
  );

  if (wrong) {
    throw new Error(`Period ${period.id}: Stripe's ${wrong.kind} line doesn't match the ledger`);
  }
}

/** Every line is on them by now, so Stripe can collect the ones that waited for it as drafts. */
async function sendOwnInvoices(items: readonly Stripe.InvoiceItem[]): Promise<void> {
  const ids = items.flatMap(({ invoice }) =>
    typeof invoice === "string" ? invoice : (invoice?.id ?? []),
  );

  const invoices = await Promise.all(
    [...new Set(ids)].map((id) => stripeClient.invoices.retrieve(id)),
  );

  await Promise.all(
    invoices
      .filter((invoice) => invoice.status === "draft" && invoice.metadata?.periodId)
      .map(({ id }) => stripeClient.invoices.finalizeInvoice(id, { auto_advance: true })),
  );
}

/** Puts what a closed period owes on an invoice, whatever a run that died already put there. */
async function invoicePeriod({
  cardId,
  customerId,
  draft,
  lines,
  period,
}: Bill & { draft: Stripe.Invoice | null; lines: readonly Line[] }): Promise<void> {
  const posted = await findPosted({ customerId, period });

  const missing = lines.filter(
    ({ kind }) => !posted.some((item) => item.metadata?.charge === kind),
  );

  const target =
    missing.length > 0 ? (draft ?? (await openOwnInvoice({ cardId, customerId, period }))) : null;

  const added = target
    ? await Promise.all(
        missing.map((line) => postLine({ customerId, invoiceId: target.id, line, period })),
      )
    : [];

  const items = [...posted, ...added];
  checkPosted({ items, lines, period });
  await sendOwnInvoices(items);
}

/**
 * Bills one ended period once: its usage goes on the renewal's draft when there is one, and on an
 * invoice of its own otherwise. Every step looks at what Stripe already has, so a run that died
 * anywhere is finished by the next, and `billedAt` is the last thing written.
 */
export async function billPeriod({
  cardId,
  customerId,
  draft,
  period,
}: Bill & {
  /** The renewal's invoice, only while it's still a draft. */
  draft: Stripe.Invoice | null;
}): Promise<void> {
  await closePeriod(period);
  const lines = await readLines(period.id);

  if (lines.length > 0) {
    await invoicePeriod({ cardId, customerId, draft, lines, period });
  }

  await found(
    prisma.orm.public.BrandPeriod.where({ id: period.id }).updateAll({ billedAt: new Date() }),
  );
}

/** The company's periods that ended and aren't billed yet: all but the one each live plan is in. */
export async function listPeriodsToBill(organizationId: string): Promise<BrandPeriod[]> {
  const live = await prisma.orm.public.Subscription.where({
    endedAt: null,
    plan: COMPANY_PLAN.name,
    provider: "stripe",
    referenceId: organizationId,
  })
    .select("id", "periodStart")
    .all();

  return prisma.orm.public.BrandPeriod.where({ billedAt: null, organizationId })
    .where((period) =>
      and(
        ...live.map(({ id, periodStart }) =>
          not(
            and(
              period.subscriptionId.eq(id),
              ...(periodStart ? [period.startsAt.eq(periodStart)] : []),
            ),
          ),
        ),
      ),
    )
    .orderBy((row) => row.startsAt.asc())
    .all();
}
