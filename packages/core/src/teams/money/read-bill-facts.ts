import "server-only";
import {
  type BrandBillNoticeKind,
  type BrandPeriod,
  type TransactionClient,
  desc,
} from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { toCents, toMonthCents } from "../../brands/billing/_utils/bill-amounts";
import { readBillTerms } from "../../brands/billing/_utils/bill-terms";
import { listHeld } from "../../brands/billing/_utils/held";
import { getLimitState } from "../../brands/billing/_utils/note-bill";
import { findOpenPause, isPausedAt } from "../../companies/money/card-pause";
import { findLivePlan, getPlanMonth } from "../../companies/money/find-live-plan";
import { type ShownCeiling, readShownCeiling } from "./_utils/read-ceiling";

const NOTICES = [
  "limitNear",
  "limitReached",
  "paymentFailed",
  "usageJump",
] as const satisfies readonly BrandBillNoticeKind[];

export type TeamsBillFacts = {
  aiCents: number;
  currency: string;
  limitCents: number | null;
  isPaused: boolean;
  /** When a card that failed closes the plan, or closed it. Null when none did. */
  until: Date | null;
  what: (typeof NOTICES)[number];
};

type Asked = { now: Date; organizationId: string; what: string };

/**
 * The month it's about: the one a card that failed closed, or the one its plan is in, since on a card's last day the
 * next one can have a month open too.
 */
async function findMonth(
  db: TransactionClient,
  { now, organizationId, what }: Asked,
): Promise<BrandPeriod | null> {
  const [plan, months] = await Promise.all([
    findLivePlan(db, { now, organizationId, product: "teams" }),
    db.query.brandPeriods.findMany({
      orderBy: (row) => [desc(row.startsAt), desc(row.id)],
      where: { closedAt: { isNull: true }, organizationId, startsAt: { lte: now } },
    }),
  ]);

  if (what === "paymentFailed") {
    return months.find((month) => findOpenPause(month)) ?? null;
  }

  const startsAt = plan && getPlanMonth(plan, now).startsAt.getTime();

  const month = months.find(
    (one) => one.subscriptionId === plan?.id && one.startsAt.getTime() === startsAt,
  );

  return month ?? null;
}

/**
 * Null when it isn't true anymore: a card that was paid, a limit that was raised or taken away, or a new month that's
 * far from it.
 */
export async function readTeamsBillFacts(
  db: TransactionClient,
  { now, organizationId, what: asked }: Asked,
): Promise<TeamsBillFacts | null> {
  const what = NOTICES.find((notice) => notice === asked);

  const [terms, held, period] = await Promise.all([
    readBillTerms(db, organizationId),
    listHeld(db, [organizationId]),
    findMonth(db, { now, organizationId, what: asked }),
  ]);

  if (!what || !period) {
    return null;
  }

  const isAboutLimit = what === "limitNear" || what === "limitReached";

  if (isAboutLimit && !getLimitState({ held, period, terms })) {
    return null;
  }

  return {
    aiCents: toMonthCents(period.settledMicros, period),
    currency: period.currency ?? DEFAULT_CURRENCY,
    isPaused: isPausedAt(period, now),
    limitCents: terms.limitMicros === null ? null : toCents(terms.limitMicros),
    until: findOpenPause(period),
    what,
  };
}

export type TeamsCeilingFacts = Omit<ShownCeiling, "state"> & {
  state: NonNullable<ShownCeiling["state"]>;
};

export async function readTeamsCeilingFacts(
  db: TransactionClient,
  { now, organizationId, what }: Asked,
): Promise<TeamsCeilingFacts | null> {
  const shown = await readShownCeiling(db, { now, organizationId });
  const state = shown?.state;
  const isStillSo = what === { near: "ceilingNear", reached: "ceilingReached" }[state ?? "near"];
  return shown && state && isStillSo ? { ...shown, state } : null;
}
