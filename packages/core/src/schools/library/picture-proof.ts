import "server-only";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { digestSecret } from "../access/seal";
import { isSame } from "../keys/derive-key";

const countDays = () => Math.floor(Date.now() / MS_PER_DAY);

function sign({ lastDay, pathname }: { lastDay: number; pathname: string }): string {
  return `${lastDay}.${digestSecret(`lesson-picture:${lastDay}:${pathname}`)}`;
}

/**
 * What lets an address open one picture until the end of next week. A lesson is read again each time it's
 * opened, and all week its addresses are the same, so a browser keeps the pictures it has.
 */
export function signPicture(pathname: string): string {
  const lastDay = (Math.floor(countDays() / DAYS_PER_WEEK) + 2) * DAYS_PER_WEEK;
  return sign({ lastDay, pathname });
}

export function isSignedPicture({ pathname, proof }: { pathname: string; proof: string }): boolean {
  const [days] = proof.split(".");
  const lastDay = Number(days);
  return lastDay >= countDays() && isSame(sign({ lastDay, pathname }), proof);
}
