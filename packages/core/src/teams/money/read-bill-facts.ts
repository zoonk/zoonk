import "server-only";
import { type BrandBillNoticeKind, prisma } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { toCents, toMonthCents } from "../../brands/billing/_utils/bill-amounts";
import { readBillTerms } from "../../brands/billing/_utils/bill-terms";

export type TeamsBillFacts = {
  /** What its AI cost this month until now, in cents of `currency`. */
  aiCents: number;
  currency: string;
  limitCents: number | null;
  /** The last day a card that failed still counts. */
  until: Date;
  what: BrandBillNoticeKind;
};

const NOTICES = ["limitNear", "limitReached", "paymentFailed", "usageJump"] as const;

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
