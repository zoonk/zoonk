import { type BillCurrency } from "./bill-currencies";

/**
 * What a company pays for Zoonk for Teams in each currency, in cents: `person` for each one it adds,
 * each month, and about what each use of AI adds. A bill holds the real amount of the AI.
 */
export const TEAM_PRICES = {
  brl: { call: 240, chat: 18, lesson: 370, person: 1900 },
  eur: { call: 40, chat: 3, lesson: 60, person: 450 },
  gbp: { call: 32, chat: 2, lesson: 50, person: 400 },
  mxn: { call: 840, chat: 60, lesson: 1300, person: 7900 },
  usd: { call: 40, chat: 3, lesson: 60, person: 500 },
} as const satisfies Record<
  BillCurrency,
  { call: number; chat: number; lesson: number; person: number }
>;

/** How the example month's AI, counted in US cents, reads in each currency. */
const PER_DOLLAR: Record<BillCurrency, number> = {
  brl: 5.68,
  eur: 0.94,
  gbp: 0.78,
  mxn: 20.03,
  usd: 1,
};

/** About what AI that costs this many US cents adds to a bill in its own currency, in cents. */
export function toBillCents({ currency, usdCents }: { currency: BillCurrency; usdCents: number }) {
  return Math.ceil(usdCents * PER_DOLLAR[currency]);
}

/** An example, until companies use it: 3 in 10 people learn something in a month, and what each of them uses. */
const LEARNING_SHARE = 0.3;
const EACH = { calls: 2, lessons: 2.9 };
const AI_CENTS = { call: 42, chatsAndHelp: 12, lesson: 65 };

const UNIT = 100;

/** Whole units of the currency, as nobody reads an estimate's cents, unless that would say it's nothing. */
function roundEstimate(cents: number) {
  return cents < UNIT ? Math.round(cents) : Math.round(cents / UNIT) * UNIT;
}

/** An example month for a team of this size, in cents. One person alone pays nothing. */
export function estimateTeamMonth({
  currency,
  people,
  withCalls,
}: {
  currency: BillCurrency;
  people: number;
  withCalls: boolean;
}) {
  const alone = people <= 1;
  const learners = alone ? 0 : Math.round(people * LEARNING_SHARE);
  const rate = PER_DOLLAR[currency];

  const lessons = learners * EACH.lessons * AI_CENTS.lesson * rate;
  const calls = withCalls ? learners * EACH.calls * AI_CENTS.call * rate : 0;
  const chatsAndHelp = learners * AI_CENTS.chatsAndHelp * rate;
  const team = alone ? 0 : people * TEAM_PRICES[currency].person;

  return {
    calls: { amount: roundEstimate(calls), count: learners * EACH.calls },
    chatsAndHelp: roundEstimate(chatsAndHelp),
    learners,
    lessons: { amount: roundEstimate(lessons), count: Math.round(learners * EACH.lessons) },
    team,
    total: roundEstimate(team + lessons + calls + chatsAndHelp),
  };
}
