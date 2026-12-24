import { type Filter, and } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { RECORDING_OFFER_HOURS, SPOKEN_TAKE_RETENTION_DAYS } from "../spoken-take-contract";

/** Takes disputed before this are past retention, even before the sweep deletes them. */
export function getRetentionStart(now: Date = new Date()): Date {
  return new Date(now.getTime() - SPOKEN_TAKE_RETENTION_DAYS * MS_PER_DAY);
}

/** A take disputed before this no longer takes a recording. */
export function getRecordingOfferStart(now: Date = new Date()): Date {
  return new Date(now.getTime() - RECORDING_OFFER_HOURS * MS_PER_HOUR);
}

/** When a take disputed at `disputedAt` and its recording are deleted. */
export function getRetentionEnd(disputedAt: Date): Date {
  return new Date(disputedAt.getTime() + SPOKEN_TAKE_RETENTION_DAYS * MS_PER_DAY);
}

/** Disputed takes still within retention. */
export function unexpiredTakesWhere(now: Date = new Date()): Filter<"SpokenTake"> {
  return (take) => take.disputedAt.gte(getRetentionStart(now));
}

/** A learner's recordings kept or being sent: what the cap counts. */
export function keptRecordingsWhere(userId: string, now: Date = new Date()): Filter<"SpokenTake"> {
  return (take, tools) =>
    and(unexpiredTakesWhere(now)(take, tools), take.sharedAt.isNotNull(), take.userId.eq(userId));
}
