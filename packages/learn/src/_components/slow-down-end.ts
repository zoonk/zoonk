import { type HelpLimit } from "./help-limit-notice";

const MS_PER_SECOND = 1000;

/** The latest instant a `Date` holds (ECMAScript's own bound): a later end would be no instant. */
const LATEST_INSTANT_MS = 8.64e15;

/** When a short break of `seconds` counted from `from` ends: any wait still lands on an instant. */
export function slowDownEnd(from: number, seconds: number): number {
  return Math.min(from + seconds * MS_PER_SECOND, LATEST_INSTANT_MS);
}

export function timedSlowDown<Limit extends HelpLimit>(limit: Limit): Limit {
  return limit.status === "slowDown" && !limit.availableAt
    ? {
        ...limit,
        availableAt: new Date(slowDownEnd(Date.now(), limit.retryAfterSeconds)).toISOString(),
      }
    : limit;
}
