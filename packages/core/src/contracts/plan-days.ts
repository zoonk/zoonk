import { type Subscription } from "@zoonk/db";
import { addIsoDays, parseIsoDay } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";

type StoredPlan = Pick<
  Subscription,
  | "cancelAt"
  | "endedAt"
  | "id"
  | "periodEnd"
  | "periodStart"
  | "plan"
  | "provider"
  | "referenceId"
  | "seats"
  | "status"
> & { contract: { coveredIds: string[] } | null };

export type HeldPlan = {
  /** Which of the signer's own it covers. Empty means all of them. */
  coveredIds: string[];
  /** When it stops, not included. Null for one paid by card, which renews until it's canceled. */
  endsAt: Date | null;
  id: string;
  isTrial: boolean;
  /** Its card hasn't paid a first month yet, which takes Stripe an hour, or two weeks of asking when it's refused. */
  isUnpaid: boolean;
  plan: string;
  provider: Subscription["provider"];
  /** Who has it: a company, a school or a network. */
  referenceId: string;
  startsAt: Date;
};

export const HELD_PLAN_FIELDS = {
  columns: {
    cancelAt: true,
    endedAt: true,
    id: true,
    periodEnd: true,
    periodStart: true,
    plan: true,
    provider: true,
    referenceId: true,
    seats: true,
    status: true,
  },
} as const;

/** A card's row isn't a plan until its first payment goes through. */
const NEVER_PAID = new Set(["incomplete", "incomplete_expired"]);

export function isNeverPaid(status: string | null): boolean {
  return NEVER_PAID.has(status ?? "");
}

/**
 * A plan's days, however it's paid. One given by hand ends on its own date. One paid by card renews, and
 * Stripe's row says when it ended, so a renewal we hear about late closes nothing.
 */
export function toHeldPlan(stored: StoredPlan): HeldPlan | null {
  const { cancelAt, contract, endedAt, periodEnd, periodStart, status } = stored;

  if (!periodStart || isNeverPaid(status)) {
    return null;
  }

  return {
    coveredIds: contract?.coveredIds ?? [],
    endsAt: endedAt ?? (stored.provider === "stripe" ? cancelAt : periodEnd),
    id: stored.id,
    isTrial: status === "trialing",
    isUnpaid: stored.provider === "stripe" && stored.seats === null,
    plan: stored.plan,
    provider: stored.provider,
    referenceId: stored.referenceId,
    startsAt: periodStart,
  };
}

export function isHeldAt(plan: HeldPlan, now: Date): boolean {
  return plan.startsAt <= now && (plan.endsAt === null || now < plan.endsAt);
}

/** The first moment of a day and the first after another, by the customer's own clock. */
export function toMoments({
  endsOn,
  startsOn,
  timeZone,
}: {
  endsOn: string;
  startsOn: string;
  timeZone: string;
}): { endsAt: Date; startsAt: Date } {
  const after = addIsoDays({ day: endsOn, days: 1 });

  return {
    endsAt: getStartOfLocalDay({ localDate: parseIsoDay(after), timeZone }),
    startsAt: getStartOfLocalDay({ localDate: parseIsoDay(startsOn), timeZone }),
  };
}
