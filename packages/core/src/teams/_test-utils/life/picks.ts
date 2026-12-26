/** What a life picks from: the days around today, the hours our jobs look at, and the prices there are. */
export const CARD_CENTS = 500;
export const FIXED_CENTS = 90_000;
export const AI_INSIDE = [null, null, 100] as const;
export const CENTS_OF_AI = { from: 1, to: 90 };
const DEAR = { from: 3000, to: 9000 };
/** So much that our own ceiling is near after a few. */
export const DEAR_COSTS = [DEAR, DEAR, CENTS_OF_AI] as const;
/** What a company lets its AI cost each month, in cents of a dollar: room for a lesson or two. */
const LIMIT = { ofAFew: 300, ofALesson: 100, ofTwo: 200 };
export const LIMITS = [null, LIMIT.ofALesson, LIMIT.ofTwo, LIMIT.ofAFew] as const;
/** A lesson costs the most and has the most rules. */
export const KINDS_OF_WORK = [
  "lesson",
  "lesson",
  "lesson",
  "map",
  "outline",
  "outline",
  "script",
  "test",
  "call",
  "chat",
] as const;
/** The same one is asked for again now and then. */
export const ABOUT = ["one", "one", "other"] as const;
export const FIRST_NAMES = ["Bo", "Cy", "Di", "Ed", "Fay", "Gil", "Hal", "Ida"] as const;
export const LETTERS = 26;
export const OF_PAYMENTS = { from: 0, to: 5 };
export const FIRST_LETTER = 97;
export const MOST_AT_ONCE = 3;
export const ONE_IN_SEVEN = { from: 0, to: 6 };
export const ONE_IN_THREE = { from: 0, to: 2 };
export const FIFTHS = { from: 0, to: 4 };

export const DAY = {
  daysAgo: -3,
  fewDays: 3,
  fortnight: 16,
  month: 31,
  nextWeek: 6,
  soon: 5,
  threeMonths: 100,
  threeWeeks: 20,
  tomorrow: 1,
  yesterday: -1,
} as const;

/** The hours our jobs look at, and what's just before and after them. */
const MINUTE = { afterDawn: 245, afterJob: 30, midnight: 5, morning: 600, night: 1425, noon: 840 };

export const LATE = MINUTE.night;

export const MINUTES = [
  MINUTE.midnight,
  MINUTE.afterJob,
  MINUTE.afterDawn,
  MINUTE.morning,
  MINUTE.noon,
  MINUTE.night,
] as const;

export const DAYS_AROUND = [
  DAY.daysAgo,
  DAY.yesterday,
  0,
  0,
  DAY.tomorrow,
  2,
  DAY.soon,
  DAY.fortnight,
] as const;

export const FIRST_DAYS = [
  null,
  null,
  DAY.daysAgo,
  0,
  DAY.tomorrow,
  DAY.tomorrow,
  DAY.fewDays,
  DAY.nextWeek,
  DAY.threeWeeks,
] as const;

export const DAYS_TO_WAIT = [
  0,
  DAY.tomorrow,
  DAY.tomorrow,
  DAY.tomorrow,
  2,
  DAY.fewDays,
  DAY.nextWeek,
  DAY.fortnight,
  DAY.month,
] as const;

export const SHORT_WAITS = [0, DAY.tomorrow, DAY.tomorrow, DAY.fortnight] as const;
export const SLOW_WAITS = [0, DAY.tomorrow, DAY.fortnight, DAY.month, DAY.month] as const;
export const LONG_WAITS = Array.from({ length: DAYS_TO_WAIT.length }, () => DAY.month);

export const JOBS = ["on time", "on time", "on time", "late", "twice", "none", "cut"] as const;

export const DAYS_TO_START = [
  DAY.yesterday,
  0,
  0,
  DAY.tomorrow,
  DAY.tomorrow,
  DAY.soon,
  DAY.threeWeeks,
] as const;

export const DAYS_LONG = [DAY.fewDays, DAY.fortnight, DAY.month, DAY.threeMonths] as const;
export const DAYS_TO_END = [0, 0, DAY.tomorrow, DAY.fewDays, DAY.fortnight, DAY.month] as const;
