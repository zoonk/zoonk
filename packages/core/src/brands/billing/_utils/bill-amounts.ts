import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";
import { type BrandPeriod } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_WEEK } from "@zoonk/utils/date";
import { SUBSCRIPTION_CENTS } from "./company-plan";

export const MICROS_PER_CENT = 10_000;
export const MICROS_PER_DOLLAR = 1_000_000;

export const SUBSCRIPTION_MICROS = BigInt(SUBSCRIPTION_CENTS * MICROS_PER_CENT);

export const FINISHED_LESSON_MICROS = BRAND_PRICES.finishedLesson * MICROS_PER_CENT;

/** Set aside while one lesson is written, enough for one that needs a round of fixes. */
export const LESSON_HOLD_MICROS = 800_000;

/**
 * What one person can start in a day on a company's bill: plans, and lessons not written yet. A
 * company has no limit unless it sets one, so one account can't run its bill up.
 */
export const PERSON_DAY_STARTS = { goal: 3, lesson: 10 } as const;

/** Lessons on a company's page that one person can finish in a day on its bill. The rest are free. */
export const PERSON_DAY_FINISHES = 10;

/** What a new lesson takes from one person's day, or from a page's guests'. */
export const LESSON_DAY_MICROS = 500_000;

/** Room for one more person to start one new lesson. */
export const NEW_LESSON_MICROS = BigInt(LESSON_HOLD_MICROS + FINISHED_LESSON_MICROS);

/**
 * What a hold is for, which starts its work key. A `call` ends with its first recorded call; a
 * `finish` waits for a person to finish a lesson, a `practice` ends with its run; any other ends with its workflow.
 */
export type HoldWork =
  | "call"
  | "finish"
  | "goal"
  | "lesson"
  | "map"
  | "outline"
  | "practice"
  | "system";

/** Work that never said it ended gives its hold back after this long. */
export const HOLD_LIFE_MS: Record<HoldWork, number> = {
  call: MS_PER_HOUR,
  finish: MS_PER_WEEK,
  goal: MS_PER_DAY,
  lesson: MS_PER_DAY,
  map: MS_PER_DAY,
  outline: MS_PER_DAY,
  practice: MS_PER_DAY,
  system: MS_PER_DAY,
};

export function toWorkKey(work: HoldWork, id: string): string {
  return `${work}:${id}`;
}

export function toRewriteWork(fixId: string): string {
  return `rewrite:${fixId}`;
}

export function toFinishKey({ lessonId, userId }: { lessonId: string; userId: string }): string {
  return `${userId}:${lessonId}`;
}

export function toCents(micros: bigint): number {
  return Number(micros / BigInt(MICROS_PER_CENT));
}

export function toMicros(cents: number): bigint {
  return BigInt(cents) * BigInt(MICROS_PER_CENT);
}

const RATE_DECIMALS = 8;
const RATE_SCALE = 10n ** BigInt(RATE_DECIMALS);

/** A rate comes from the database as text with eight decimals, and money is never counted in floating point. */
function readRate(rate: string): bigint {
  const [whole = "", decimals = ""] = rate.split(".");
  return BigInt(whole + decimals.padEnd(RATE_DECIMALS, "0"));
}

/**
 * Dollars of AI as finished cents of the month's own currency, rounded down. Every page, notice and invoice turns
 * them here, once for each sum, so they show the same number.
 */
export function toMonthCents(micros: bigint, { usdRate }: Pick<BrandPeriod, "usdRate">): number {
  return usdRate === null ? toCents(micros) : toCents((micros * readRate(usdRate)) / RATE_SCALE);
}
