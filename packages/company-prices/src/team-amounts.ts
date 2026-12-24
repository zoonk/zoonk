import { type BillCurrency } from "./bill-currencies";

/**
 * What a company pays for Zoonk for Teams in each currency, in cents: `person` for each one it adds,
 * each month, and about what each use of AI adds. A bill holds the real amount of the AI.
 */
export const TEAM_PRICES = {
  brl: { call: 260, chat: 18, lesson: 370, person: 1900 },
  eur: { call: 45, chat: 3, lesson: 60, person: 450 },
  gbp: { call: 36, chat: 2, lesson: 50, person: 400 },
  mxn: { call: 920, chat: 60, lesson: 1300, person: 7900 },
  usd: { call: 45, chat: 3, lesson: 60, person: 500 },
} as const satisfies Record<
  BillCurrency,
  { call: number; chat: number; lesson: number; person: number }
>;

/** What AI counted in US cents reads as in each currency. */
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
const EACH = { calls: 2, chats: 4, lessons: 2.9 };

const UNIT = 100;

/**
 * An example month for a team of this size, in cents. Each line is a count times the price the page says, so
 * anybody can check it by hand. One person alone pays nothing.
 */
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
  const price = TEAM_PRICES[currency];

  const calls = learners * EACH.calls;
  const chats = learners * EACH.chats;
  const lessons = Math.round(learners * EACH.lessons);

  const amounts = {
    calls: withCalls ? calls * price.call : 0,
    chats: chats * price.chat,
    lessons: lessons * price.lesson,
    team: alone ? 0 : people * price.person,
  };

  const sum = Object.values(amounts).reduce((total, amount) => total + amount, 0);

  return { amounts, counts: { calls, chats, lessons }, total: Math.round(sum / UNIT) * UNIT };
}
