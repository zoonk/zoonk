import "server-only";
import { type BrandBillNoticeKind, db } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { toCents, toMonthCents } from "../../brands/billing/_utils/bill-amounts";
import { readBillTerms } from "../../brands/billing/_utils/bill-terms";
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
  /** The last day a card that failed still counts. */
  until: Date;
  what: (typeof NOTICES)[number];
};

/** Null when it isn't true anymore: a card that was paid, a limit that was raised or taken away. */
export async function readTeamsBillFacts({
  now,
  organizationId,
  what: asked,
}: {
  now: Date;
  organizationId: string;
  what: string;
}): Promise<TeamsBillFacts | null> {
  const what = NOTICES.find((notice) => notice === asked);

  const [terms, period] = await Promise.all([
    readBillTerms(db, organizationId),
    db.query.brandPeriods.findFirst({
      orderBy: { startsAt: "desc" },
      where: { closedAt: { isNull: true }, organizationId, startsAt: { lte: now } },
      with: { subscription: { columns: { status: true } } },
    }),
  ]);

  if (!what || !period) {
    return null;
  }

  const isAboutLimit = what === "limitNear" || what === "limitReached";

  if (
    (what === "paymentFailed" && period.subscription.status !== "past_due") ||
    (isAboutLimit && terms.limitMicros === null)
  ) {
    return null;
  }

  return {
    aiCents: toMonthCents(period.settledMicros, period),
    currency: period.currency ?? DEFAULT_CURRENCY,
    limitCents: terms.limitMicros === null ? null : toCents(terms.limitMicros),
    until: new Date(period.startsAt.getTime() + MS_PER_WEEK),
    what,
  };
}

export type TeamsCeilingFacts = Omit<ShownCeiling, "state"> & {
  state: NonNullable<ShownCeiling["state"]>;
};

export async function readTeamsCeilingFacts({
  now,
  organizationId,
  what,
}: {
  now: Date;
  organizationId: string;
  what: string;
}): Promise<TeamsCeilingFacts | null> {
  const shown = await readShownCeiling(db, { now, organizationId });
  const state = shown?.state;
  const isStillSo = what === { near: "ceilingNear", reached: "ceilingReached" }[state ?? "near"];
  return shown && state && isStillSo ? { ...shown, state } : null;
}
