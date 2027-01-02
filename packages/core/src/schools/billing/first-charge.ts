import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";

/** Stripe starts a trial's clock no closer than two days, and its page takes a moment to open. */
const SHORTEST_WAIT_MS = 2 * MS_PER_DAY + MS_PER_HOUR;

/**
 * When a card pays for the first time if somebody buys now, for the page that says it and the checkout that
 * does it: once their trial ends, a day or two later when it's nearly over, or today without one.
 */
export function getFirstCharge({
  now,
  timeZone,
  trialEndsAt,
}: {
  now: Date;
  timeZone: string;
  /** Null with no trial of their own. */
  trialEndsAt: Date | null;
}): { on: string; waitsUntil: Date | null } {
  const waitsUntil =
    trialEndsAt && new Date(Math.max(trialEndsAt.getTime(), now.getTime() + SHORTEST_WAIT_MS));

  return { on: getIsoDay({ now: waitsUntil ?? now, timeZone }), waitsUntil };
}
