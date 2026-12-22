import "server-only";
import { BRAND_READ_SCOPE } from "@zoonk/auth/brand-access-contract";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { isUnpaid } from "@zoonk/auth/stripe/stop-web-plus";
import { type BrandPeriod, type Subscription, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { toCents, toWorkKey } from "./_utils/bill-amounts";
import { COMPANY_PLAN, PAYMENT_GRACE_DAYS, SUBSCRIPTION_CENTS } from "./_utils/company-plan";
import { type CompanyInvoice, type CompanyMonth, type CompanyPlanStatus } from "./bill-contract";
import { isCompanyFull } from "./full-bills";
import { listWaitingRewrites } from "./hold-approved-rewrite";
import type Stripe from "stripe";

const INVOICES_SHOWN = 24;

function toPlanStatus(subscription: Subscription | null): CompanyPlanStatus {
  if (!subscription) {
    return { status: "none" };
  }

  if (subscription.endedAt || subscription.status === "canceled") {
    return { endedAt: subscription.endedAt?.toISOString() ?? null, status: "canceled" };
  }

  if (isUnpaid(subscription) && subscription.periodStart) {
    const endsAt = subscription.periodStart.getTime() + PAYMENT_GRACE_DAYS * MS_PER_DAY;
    return { sponsorEndsAt: new Date(endsAt).toISOString(), status: "pastDue" };
  }

  const endsAt = subscription.cancelAt ?? subscription.periodEnd;

  return (subscription.cancelAtPeriodEnd || subscription.cancelAt) && endsAt
    ? { endsAt: endsAt.toISOString(), status: "canceling" }
    : { status: "active" };
}

/** Edits whose pictures or audio wait, and lessons whose rewrite does. */
async function countWaiting(organizationId: string): Promise<CompanyMonth["waiting"]> {
  const [changes, flagged, approved] = await Promise.all([
    prisma.contentFix.count({
      where: {
        mediaOwedAt: { not: null },
        mediaUnconfirmed: false,
        organizationId,
        status: "proposed",
      },
    }),
    prisma.lesson.findMany({
      select: { id: true },
      where: {
        contentStatus: "completed",
        organizationId,
        reviewFlags: { some: { status: "open" } },
      },
    }),
    listWaitingRewrites(organizationId),
  ]);

  return { changes, lessons: new Set([...flagged.map(({ id }) => id), ...approved]).size };
}

async function toMonth(period: BrandPeriod, limitMicros: bigint | null): Promise<CompanyMonth> {
  const { organizationId } = period;

  const [sums, newLessons, limitReached] = await Promise.all([
    prisma.brandCharge.groupBy({
      _count: { id: true },
      _sum: { amountMicros: true },
      by: ["kind"],
      where: { periodId: period.id },
    }),
    prisma.brandHold.count({
      where: {
        periodId: period.id,
        settledMicros: { gt: 0 },
        workKey: { startsWith: toWorkKey("lesson", "") },
      },
    }),
    isCompanyFull(organizationId),
  ]);

  const ai = sums.find(({ kind }) => kind === "ai");
  const lesson = sums.find(({ kind }) => kind === "lesson");
  const aiCents = toCents(BigInt(ai?._sum.amountMicros ?? 0));
  const lessonCents = toCents(BigInt(lesson?._sum.amountMicros ?? 0));

  return {
    aiCents,
    endsAt: period.endsAt.toISOString(),
    finishedLessons: lesson?._count.id ?? 0,
    lessonCents,
    limitCents: limitMicros === null ? null : toCents(limitMicros),
    limitReached,
    newLessons,
    startsAt: period.startsAt.toISOString(),
    subscriptionCents: SUBSCRIPTION_CENTS,
    totalCents: SUBSCRIPTION_CENTS + aiCents + lessonCents,
    waiting: limitReached ? await countWaiting(organizationId) : { changes: 0, lessons: 0 },
  };
}

/** The company's plan and running month, for its owners, read from our own ledger. */
export async function getCompanyBill({ organizationId }: { organizationId?: string } = {}): Promise<
  BrandRefusal | { month: CompanyMonth | null; plan: CompanyPlanStatus; status: "ready" }
> {
  const actor = await getBrandActor({ organizationId, role: "owner", toolScope: BRAND_READ_SCOPE });

  if (actor.status !== "ready") {
    return actor;
  }

  const [subscription, period, site] = await Promise.all([
    prisma.subscription.findFirst({
      orderBy: [{ endedAt: { nulls: "first", sort: "desc" } }, { id: "desc" }],
      where: { plan: COMPANY_PLAN.name, provider: "stripe", referenceId: actor.organizationId },
    }),
    prisma.brandPeriod.findFirst({
      orderBy: { startsAt: "desc" },
      where: { organizationId: actor.organizationId },
    }),
    prisma.brandSite.findUnique({
      select: { monthlyLimitMicros: true },
      where: { organizationId: actor.organizationId },
    }),
  ]);

  return {
    month: period && (await toMonth(period, site?.monthlyLimitMicros ?? null)),
    plan: toPlanStatus(subscription),
    status: "ready",
  };
}

const INVOICE_STATUS: Partial<Record<Stripe.Invoice.Status, CompanyInvoice["status"]>> = {
  open: "due",
  paid: "paid",
  uncollectible: "due",
  void: "void",
};

/** What the company was billed before, newest first, each with Stripe's own page for it. */
export async function listCompanyInvoices({
  organizationId,
}: { organizationId?: string } = {}): Promise<
  BrandRefusal | { invoices: CompanyInvoice[]; status: "ready" }
> {
  const actor = await getBrandActor({ organizationId, role: "owner" });

  if (actor.status !== "ready") {
    return actor;
  }

  const company = await prisma.organization.findUniqueOrThrow({
    select: { stripeCustomerId: true },
    where: { id: actor.organizationId },
  });

  if (!company.stripeCustomerId) {
    return { invoices: [], status: "ready" };
  }

  const { data } = await stripeClient.invoices.list({
    customer: company.stripeCustomerId,
    limit: INVOICES_SHOWN,
  });

  return {
    invoices: data.flatMap((invoice) => {
      const status = invoice.status && INVOICE_STATUS[invoice.status];

      return status
        ? [
            {
              amountCents: invoice.total,
              createdAt: new Date(invoice.created * 1000).toISOString(),
              id: invoice.id,
              status,
              url: invoice.hosted_invoice_url ?? null,
            },
          ]
        : [];
    }),
    status: "ready",
  };
}
