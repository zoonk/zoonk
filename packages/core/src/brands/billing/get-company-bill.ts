import "server-only";
import { BRAND_READ_SCOPE } from "@zoonk/auth/brand-access-contract";
import { isUnpaid } from "@zoonk/auth/stripe/stop-web-plus";
import {
  type BrandPeriod,
  type Subscription,
  and,
  countRows,
  likePattern,
  prisma,
} from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { cacheTag } from "next/cache";
import { brandTeamTag } from "../../cache/tags";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { toCents, toWorkKey } from "./_utils/bill-amounts";
import { COMPANY_PLAN, PAYMENT_GRACE_DAYS, SUBSCRIPTION_CENTS } from "./_utils/company-plan";
import { askBilling } from "./ask-billing";
import { type CompanyInvoice, type CompanyMonth, type CompanyPlanStatus } from "./bill-contract";
import { isCompanyFull } from "./full-bills";
import { listWaitingRewrites } from "./hold-approved-rewrite";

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
    countRows(
      prisma.orm.public.ContentFix.where((row) =>
        and(
          row.mediaOwedAt.isNotNull(),
          row.mediaUnconfirmed.eq(false),
          row.organizationId.eq(organizationId),
          row.status.eq("proposed"),
        ),
      ),
    ),
    prisma.orm.public.Lesson.where((row) =>
      and(
        row.contentStatus.eq("completed"),
        row.organizationId.eq(organizationId),
        row.reviewFlags.some((reviewFlag) => reviewFlag.status.eq("open")),
      ),
    )
      .select("id")
      .all(),
    listWaitingRewrites(organizationId),
  ]);

  return { changes, lessons: new Set([...flagged.map(({ id }) => id), ...approved]).size };
}

async function toMonth(period: BrandPeriod, limitMicros: bigint | null): Promise<CompanyMonth> {
  const { organizationId } = period;

  const [sums, newLessons, limitReached] = await Promise.all([
    prisma.orm.public.BrandCharge.where({ periodId: period.id })
      .groupBy("kind")
      .aggregate((charges) => ({
        amountMicros: charges.sumBigInt("amountMicros"),
        count: charges.count(),
      })),
    countRows(
      prisma.orm.public.BrandHold.where((row) =>
        and(
          row.periodId.eq(period.id),
          row.settledMicros.gt(0),
          row.workKey.like(likePattern.startsWith(toWorkKey("lesson", ""))),
        ),
      ),
    ),
    isCompanyFull(organizationId),
  ]);

  const ai = sums.find(({ kind }) => kind === "ai");
  const lesson = sums.find(({ kind }) => kind === "lesson");
  const aiCents = toCents(ai?.amountMicros ?? 0n);
  const lessonCents = toCents(lesson?.amountMicros ?? 0n);

  return {
    aiCents,
    endsAt: period.endsAt.toISOString(),
    finishedLessons: lesson?.count ?? 0,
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
  "use cache: private";

  const actor = await getBrandActor({ organizationId, role: "owner", toolScope: BRAND_READ_SCOPE });

  if (actor.status !== "ready") {
    return actor;
  }

  cacheTag(brandTeamTag(actor.organizationId));

  const [subscription, period, site] = await Promise.all([
    prisma.orm.public.Subscription.where({
      plan: COMPANY_PLAN.name,
      provider: "stripe",
      referenceId: actor.organizationId,
    })
      .orderBy([(row) => row.endedAt.desc({ nulls: "first" }), (row) => row.id.desc()])
      .first(),
    prisma.orm.public.BrandPeriod.where({ organizationId: actor.organizationId })
      .orderBy((row) => row.startsAt.desc())
      .first(),
    prisma.orm.public.BrandSite.where({ organizationId: actor.organizationId })
      .select("monthlyLimitMicros")
      .first(),
  ]);

  return {
    month: period && (await toMonth(period, site?.monthlyLimitMicros ?? null)),
    plan: toPlanStatus(subscription),
    status: "ready",
  };
}

/** What the company was billed before, newest first. Throws when Stripe doesn't answer. */
export async function listCompanyInvoices({
  organizationId,
}: { organizationId?: string } = {}): Promise<
  BrandRefusal | { invoices: CompanyInvoice[]; status: "ready" }
> {
  "use cache: private";

  const actor = await getBrandActor({ organizationId, role: "owner" });

  if (actor.status !== "ready") {
    return actor;
  }

  cacheTag(brandTeamTag(actor.organizationId));

  const { invoices } = await askBilling({
    ask: "listInvoices",
    organizationId: actor.organizationId,
  });

  return { invoices, status: "ready" };
}
