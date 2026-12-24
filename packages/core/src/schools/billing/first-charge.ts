import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";

/** Stripe starts a trial's clock no closer than this. */
const SHORTEST_WAIT_MS = 2 * MS_PER_DAY;

/**
 * When a card pays for the first time if somebody buys now, for the page that says it and the checkout that
 * does it: once their trial ends, or today when too little of it is left.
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
    trialEndsAt && trialEndsAt.getTime() - now.getTime() > SHORTEST_WAIT_MS ? trialEndsAt : null;

  return { on: getIsoDay({ now: waitsUntil ?? now, timeZone }), waitsUntil };
}
