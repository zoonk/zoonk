import "server-only";
import { type BrandBillNoticeKind, type TransactionClient } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { toCents, toMonthCents } from "../../brands/billing/_utils/bill-amounts";
import { readBillTerms } from "../../brands/billing/_utils/bill-terms";
import { findOpenPause, isPausedAt } from "../../companies/money/card-pause";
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

/** Null when it isn't true anymore: a card that was paid, a limit that was raised or taken away. */
export async function readTeamsBillFacts(
  db: TransactionClient,
  { now, organizationId, what: asked }: Asked,
): Promise<TeamsBillFacts | null> {
  const what = NOTICES.find((notice) => notice === asked);

  const [terms, period] = await Promise.all([
    readBillTerms(db, organizationId),
    db.query.brandPeriods.findFirst({
      orderBy: { startsAt: "desc" },
      where: { closedAt: { isNull: true }, organizationId, startsAt: { lte: now } },
    }),
  ]);

  if (!what || !period) {
    return null;
  }

  const isAboutLimit = what === "limitNear" || what === "limitReached";

  if (
    (what === "paymentFailed" && !findOpenPause(period)) ||
    (isAboutLimit && terms.limitMicros === null)
  ) {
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
