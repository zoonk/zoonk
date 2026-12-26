import { earliest } from "@zoonk/utils/calendar-day";
import { type LawRound, findLawEnd, findOwnEnd } from "../../required/law-reader";

/** `isOurs`: done here. `isEndGiven`: `validUntil` was read off a paper, and we didn't work it out. */
export type CertifiedFinish = {
  doneOn: Date;
  isEndGiven: boolean;
  isOurs: boolean;
  validUntil: Date | null;
};

/**
 * A company may ask for it sooner than its certificate ends, and never later. One from somewhere else is good until
 * the day it says. An end we worked out by a law is worked out by what the law says today, whatever its paper says.
 */
export function findNextDay({
  doneOn,
  everyMonths,
  isEndGiven,
  isFirst,
  isOurs,
  law,
  validUntil,
}: CertifiedFinish & {
  everyMonths: number | null;
  isFirst: boolean;
  /** Null for a course no law asks for. */
  law: LawRound | null;
}): Date | null {
  const until = law && !isEndGiven ? findLawEnd(law, { doneOn, isFirst }) : validUntil;

  const picked = findOwnEnd({ everyMonths, law }, doneOn);

  if (!until || !picked) {
    return until ?? picked;
  }

  return isOurs ? earliest(until, picked) : until;
}
