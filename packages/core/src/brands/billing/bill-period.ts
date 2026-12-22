import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { type BrandChargeKind, type BrandPeriod, prisma } from "@zoonk/db";
import { toCents } from "./_utils/bill-amounts";
import { COMPANY_PLAN } from "./_utils/company-plan";
import { lockBill } from "./_utils/lock-bill";
import { openPeriod } from "./_utils/period";
import type Stripe from "stripe";

const KINDS = ["ai", "lesson"] as const satisfies readonly BrandChargeKind[];

const ITEM_COLUMN = { ai: "aiInvoiceItemId", lesson: "lessonInvoiceItemId" } as const;

type Line = { cents: number; count: number; kind: BrandChargeKind };

/**
 * Closes a period: nothing is added to it again, and work still running moves to the next one,
 * where its calls are charged. Closing twice changes nothing.
 */
async function closePeriod(period: BrandPeriod): Promise<void> {
  const { organizationId } = period;

  await prisma.$transaction(async (tx) => {
    await lockBill(tx, organizationId);
    const now = new Date();

    const { count } = await tx.brandPeriod.updateMany({
      data: { closedAt: now, reservedMicros: 0 },
      where: { closedAt: null, id: period.id },
    });

    if (count === 0) {
      return;
    }

    const next = await openPeriod(tx, { now, organizationId });

    if (!next || next.startsAt <= period.startsAt) {
      return;
    }

    const running = await tx.brandHold.findMany({
      where: { periodId: period.id, settledAt: null },
    });

    await tx.brandHold.updateMany({
      data: { periodId: next.id },
      where: { periodId: period.id, settledAt: null },
    });

    await tx.brandPeriod.update({
      data: {
        reservedMicros: {
          increment: running.reduce(
            (sum, hold) => sum + Math.max(0, hold.heldMicros - (hold.settledMicros ?? 0)),
            0,
          ),
        },
      },
      where: { id: next.id },
    });
  });
}

/** What the ledger says a closed period owes, in whole cents, rounded down. */
async function readLines(periodId: string): Promise<Line[]> {
  const sums = await prisma.brandCharge.groupBy({
    _count: { id: true },
    _sum: { amountMicros: true },
    by: ["kind"],
    where: { amountMicros: { gt: 0 }, periodId },
  });

  return KINDS.flatMap((kind) => {
    const sum = sums.find((row) => row.kind === kind);
    const cents = toCents(BigInt(sum?._sum.amountMicros ?? 0));
    return sum && cents > 0 ? [{ cents, count: sum._count.id, kind }] : [];
  });
}

function describe({ count, kind }: Line): string {
  return kind === "ai" ? "AI usage" : `Finished lessons (${count})`;
}

type Bill = { customerId: string; period: BrandPeriod };

/** Stripe forgets an idempotency key after a day, so what it already took is looked up first. */
async function findPosted({ customerId, period }: Bill): Promise<Stripe.InvoiceItem[]> {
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
}: Bill & { invoiceId: string; line: Line }): Promise<Stripe.InvoiceItem> {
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
 * was finalized before we heard of it.
 */
async function openOwnInvoice({ customerId, period }: Bill): Promise<Stripe.Invoice> {
  const invoices = await stripeClient.invoices
    .list({ created: { gte: Math.floor(period.startsAt.getTime() / 1000) }, customer: customerId })
    .autoPagingToArray({ limit: 1000 });

  const own = invoices.find((invoice) => invoice.metadata?.periodId === period.id);

  return (
    own ??
    stripeClient.invoices.create(
      {
        auto_advance: true,
        collection_method: "charge_automatically",
        currency: "usd",
        customer: customerId,
        metadata: {
          kind: COMPANY_KIND,
          organizationId: period.organizationId,
          periodId: period.id,
        },
        pending_invoice_items_behavior: "exclude",
      },
      { idempotencyKey: `company-invoice-${period.id}` },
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

/**
 * Bills one ended period once: its usage goes on the renewal's draft when there is one, and on an
 * invoice of its own otherwise. Every step looks at what Stripe already has, so a run that died
 * anywhere is finished by the next, and an invoice is finalized only when it matches the ledger.
 */
export async function billPeriod({
  customerId,
  draft,
  period,
}: Bill & {
  /** The renewal's invoice, only while it's still a draft. */
  draft: Stripe.Invoice | null;
}): Promise<void> {
  await closePeriod(period);
  const lines = await readLines(period.id);

  if (lines.length === 0) {
    return;
  }

  const posted = await findPosted({ customerId, period });

  const missing = lines.filter(
    ({ kind }) => !posted.some((item) => item.metadata?.charge === kind),
  );

  const target =
    missing.length > 0 ? (draft ?? (await openOwnInvoice({ customerId, period }))) : null;

  const added = target
    ? await Promise.all(
        missing.map((line) => postLine({ customerId, invoiceId: target.id, line, period })),
      )
    : [];

  const items = [...posted, ...added];
  checkPosted({ items, lines, period });

  await prisma.brandPeriod.update({
    data: {
      ...Object.fromEntries(
        items.flatMap((item) => {
          const kind = KINDS.find((entry) => entry === item.metadata?.charge);
          return kind ? [[ITEM_COLUMN[kind], item.id]] : [];
        }),
      ),
      stripeInvoiceId: getInvoiceIds(items)[0],
    },
    where: { id: period.id },
  });

  await finalizeOwnInvoices(items);
}

function getInvoiceIds(items: readonly Stripe.InvoiceItem[]): string[] {
  return [
    ...new Set(
      items.flatMap(({ invoice }) => (typeof invoice === "string" ? invoice : (invoice?.id ?? []))),
    ),
  ];
}

/** An own invoice left as a draft by a run that died is sent too. */
async function finalizeOwnInvoices(items: readonly Stripe.InvoiceItem[]): Promise<void> {
  const invoices = await Promise.all(
    getInvoiceIds(items).map((id) => stripeClient.invoices.retrieve(id)),
  );

  await Promise.all(
    invoices
      .filter((invoice) => invoice.status === "draft" && invoice.metadata?.periodId)
      .map((invoice) => stripeClient.invoices.finalizeInvoice(invoice.id)),
  );
}

function isBilled(period: BrandPeriod, lines: readonly Line[]): boolean {
  return period.closedAt !== null && lines.every(({ kind }) => period[ITEM_COLUMN[kind]] !== null);
}

/**
 * The company's periods that ended and aren't on an invoice yet: those before its live
 * subscription's current one, or all of them once none is live.
 */
export async function listPeriodsToBill(organizationId: string): Promise<BrandPeriod[]> {
  const live = await prisma.subscription.findFirst({
    orderBy: { periodStart: "desc" },
    select: { periodStart: true },
    where: {
      endedAt: null,
      periodStart: { not: null },
      plan: COMPANY_PLAN.name,
      provider: "stripe",
      referenceId: organizationId,
    },
  });

  const periods = await prisma.brandPeriod.findMany({
    orderBy: { startsAt: "asc" },
    where: {
      OR: [{ aiInvoiceItemId: null }, { closedAt: null }, { lessonInvoiceItemId: null }],
      organizationId,
      startsAt: live?.periodStart ? { lt: live.periodStart } : undefined,
    },
  });

  const checked = await Promise.all(
    periods.map(async (period) => ({ lines: await readLines(period.id), period })),
  );

  return checked
    .filter(({ lines, period }) => !isBilled(period, lines))
    .map(({ period }) => period);
}
