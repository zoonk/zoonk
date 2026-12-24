import "server-only";
import { type BrandBillNoticeKind, prisma } from "@zoonk/db";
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
  /** What its AI cost this month until now, in cents of `currency`. */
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
    readBillTerms(prisma, organizationId),
    prisma.brandPeriod.findFirst({
      include: { subscription: { select: { status: true } } },
      orderBy: { startsAt: "desc" },
      where: { closedAt: null, organizationId, startsAt: { lte: now } },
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

/** What our own ceiling is, for whoever runs a company that never paid a bill. */
export type TeamsCeilingFacts = Omit<ShownCeiling, "state"> & {
  state: NonNullable<ShownCeiling["state"]>;
};

/** Null when it isn't true anymore: the bill was paid, more people came in or our team lifted it. */
export async function readTeamsCeilingFacts({
  now,
  organizationId,
  what,
}: {
  now: Date;
  organizationId: string;
  what: string;
}): Promise<TeamsCeilingFacts | null> {
  const shown = await readShownCeiling(prisma, { now, organizationId });
  const state = shown?.state;
  const isStillSo = what === { near: "ceilingNear", reached: "ceilingReached" }[state ?? "near"];
  return shown && state && isStillSo ? { ...shown, state } : null;
}
