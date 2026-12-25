import { addMonths, earliest } from "@zoonk/utils/calendar-day";

/** `isOurs`: done here. */
export type CertifiedFinish = { doneOn: Date; isOurs: boolean; validUntil: Date | null };

/**
 * A company may ask for it sooner than its certificate ends, and never later. One from somewhere else is good until
 * the day it says.
 */
export function findNextDay({
  doneOn,
  everyMonths,
  isOurs,
  validUntil,
}: CertifiedFinish & { everyMonths: number | null }): Date | null {
  const picked = everyMonths === null ? null : addMonths(doneOn, everyMonths);

  if (!validUntil || !picked) {
    return validUntil ?? picked;
  }

  return isOurs ? earliest(validUntil, picked) : validUntil;
}
