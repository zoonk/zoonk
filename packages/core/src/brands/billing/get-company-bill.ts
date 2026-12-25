import "server-only";
import { BRAND_READ_SCOPE } from "@zoonk/auth/brand-access-contract";
import { isUnpaid } from "@zoonk/auth/stripe/stop-web-plus";
import {
  type BrandPeriod,
  type Subscription,
  count,
  db,
  eq,
  matching,
  sum,
  tables,
} from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { cacheTag } from "next/cache";
import { brandTeamTag } from "../../cache/tags";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { findCardToChange } from "../sites/subscription";
import { toCents, toMonthCents, toWorkKey } from "./_utils/bill-amounts";
import { type BillTerms, readBillTerms } from "./_utils/bill-terms";
import { COMPANY_PLAN, PAYMENT_GRACE_DAYS } from "./_utils/company-plan";
import { askBilling } from "./ask-billing";
import { type CompanyInvoice, type CompanyMonth, type CompanyPlanStatus } from "./bill-contract";
import { isCompanyFull } from "./full-bills";
import { listWaitingRewrites } from "./hold-approved-rewrite";

function toPlanStatus(subscription: Subscription | undefined): CompanyPlanStatus {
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
    db.$count(
      tables.contentFixes,
      matching.contentFixes({
        mediaOwedAt: { isNotNull: true },
        mediaUnconfirmed: false,
        organizationId,
        status: "proposed",
      }),
    ),
    db.query.lessons.findMany({
      columns: { id: true },
      where: { contentStatus: "completed", organizationId, reviewFlags: { status: "open" } },
    }),
    listWaitingRewrites(organizationId),
  ]);

  return { changes, lessons: new Set([...flagged.map(({ id }) => id), ...approved]).size };
}

async function toMonth(
  period: BrandPeriod,
  { fixedMicros, limitMicros }: BillTerms,
): Promise<CompanyMonth> {
  const { organizationId } = period;

  const [sums, newLessons, limitReached] = await Promise.all([
    db
      .select({
        charges: count(),
        kind: tables.brandCharges.kind,
        micros: sum(tables.brandCharges.amountMicros),
      })
      .from(tables.brandCharges)
      .where(eq(tables.brandCharges.periodId, period.id))
      .groupBy(tables.brandCharges.kind),
    db.$count(
      tables.brandHolds,
      matching.brandHolds({
        periodId: period.id,
        settledMicros: { gt: 0 },
        workKey: { like: `${toWorkKey("lesson", "")}%` },
      }),
    ),
    isCompanyFull(organizationId),
  ]);

  const ai = sums.find(({ kind }) => kind === "ai");
  const lesson = sums.find(({ kind }) => kind === "lesson");
  const aiCents = toMonthCents(BigInt(ai?.micros ?? 0), period);
  const lessonCents = toMonthCents(BigInt(lesson?.micros ?? 0), period);
  const subscriptionCents = toCents(fixedMicros);

  return {
    aiCents,
    endsAt: period.endsAt.toISOString(),
    finishedLessons: lesson?.charges ?? 0,
    lessonCents,
    limitCents: limitMicros === null ? null : toCents(limitMicros),
    limitReached,
    newLessons,
    startsAt: period.startsAt.toISOString(),
    subscriptionCents,
    totalCents: subscriptionCents + aiCents + lessonCents,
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

  const [live, last, period, terms] = await Promise.all([
    findCardToChange(actor.organizationId),
    db.query.subscriptions.findFirst({
      orderBy: (row, { desc, sql }) => [sql`${row.endedAt} desc nulls first`, desc(row.id)],
      where: { plan: COMPANY_PLAN.name, provider: "stripe", referenceId: actor.organizationId },
    }),
    db.query.brandPeriods.findFirst({
      orderBy: { startsAt: "desc" },
      where: { organizationId: actor.organizationId },
    }),
    readBillTerms(db, actor.organizationId),
  ]);

  return {
    month: period ? await toMonth(period, terms) : null,
    plan: toPlanStatus(live ?? last),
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
