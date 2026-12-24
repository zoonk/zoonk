import { LESSON_HOLD_MICROS } from "../../../brands/billing/_utils/bill-amounts";

/** The plan's name in our subscription rows and its price's lookup key in Stripe. */
export const TEAMS_PLAN = { lookupKey: "teams_monthly", name: "teams" } as const;

/** Where a plan by card keeps the price of a person its owner agreed to, in Stripe. */
export const PERSON_CENTS_KEY = "personCents";

export const CHAT_HOLD_MICROS = 100_000;

/** What's set aside for each use, in millionths of a dollar: more than most take, and the rest goes back. */
export const USE_HOLDS = {
  call: 400_000,
  chat: CHAT_HOLD_MICROS,
  /** A situation playing itself, all twenty chats when it's close. */
  chatTest: 400_000,
  help: 20_000,
  newLesson: LESSON_HOLD_MICROS,
} as const;

/** What one person can have in a day, so nobody's script empties their company's month. */
export const PERSON_DAY = {
  /** Chats to practice, one of their own or written for the company included. A long day has a few. */
  chat: 30,
  help: 200,
} as const;

/**
 * What has a date starts past a day's most, a full limit and our own ceiling, so it needs an end too: one that's
 * started and dropped still has its date, and could be started again all day.
 */
export const DATED_TIMES = 2;

export type CompanyUse = keyof typeof USE_HOLDS;
