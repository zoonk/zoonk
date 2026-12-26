import { earliest } from "@zoonk/utils/calendar-day";
import { findRoundEnd } from "../../../requirements/clocks";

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
  season,
  validUntil,
}: CertifiedFinish & { everyMonths: number | null; season: string | null }): Date | null {
  const picked =
    everyMonths === null ? null : findRoundEnd(doneOn, { months: everyMonths, season });

  if (!validUntil || !picked) {
    return validUntil ?? picked;
  }

  return isOurs ? earliest(validUntil, picked) : validUntil;
}
