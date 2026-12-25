import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import {
  type Way,
  checkWay,
  end,
  give,
  receive,
  refuseToEnd,
  refuseToReceive,
  spend,
} from "../_test-utils/walk-plan";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

vi.mock("../../staff/_utils/staff-session", () => ({ getStaffSessionUser: vi.fn() }));

vi.mock("../../staff/staff-write-approval", () => ({
  approveStaffWrite: vi.fn(async () => ({ status: "ready", userId: STAFF })),
}));

/** Each walks through months of days, so a busy machine needs more than one ordinary test does. */
const WALK_MS = 60_000;

const STAFF = "01a2a55d-0000-7000-8000-000000000001";

const JANUARY = { from: "2027-01-01", to: "2027-01-31" };
const YEAR = { from: "2027-01-01", to: "2027-12-31" };
const FLAT = { price: 10_000, unit: "everyone" } as const;

/**
 * Two people at $4 a month each, from January 1, unless a row says something else. Every amount is worked out by
 * hand: 2 × price × days ÷ the month's days.
 */
const WAYS: Way[] = [
  {
    name: "ends on its agreed last day, said on that day",
    open: [["2027-01-01", "2027-01-31"]],
    payments: [["a", "2027-01-31", 800]],
    steps: [
      ["2027-01-01", give("a", JANUARY)],
      ["2027-01-31", end("a", "2027-01-31")],
    ],
    until: "2027-03-01",
  },
  {
    name: "goes on past its last day until our team ends it",
    open: [["2027-01-01", "2027-02-10"]],
    // February: 800 × 10 ÷ 28.
    payments: [
      ["a", "2027-01-31", 800],
      ["a", "2027-02-10", 286],
    ],
    steps: [
      ["2027-01-01", give("a", JANUARY)],
      ["2027-02-10", end("a", "2027-02-10")],
    ],
    until: "2027-04-01",
  },
  {
    name: "ends early, on a day still to come",
    open: [["2027-01-01", "2027-01-10"]],
    payments: [["a", "2027-01-10", 258]],
    steps: [
      ["2027-01-01", give("a", YEAR)],
      ["2027-01-05", end("a", "2027-01-10")],
    ],
    until: "2027-03-01",
  },
  {
    name: "is renewed at another price, and the new one ends: the old one never comes back",
    open: [["2027-01-01", "2027-02-10"]],
    payments: [
      ["a", "2027-01-31", 800],
      ["b", "2027-02-10", 357],
    ],
    steps: [
      ["2027-01-01", give("a", JANUARY)],
      ["2027-01-05", give("b", { from: "2027-02-01", price: 500, to: "2027-12-31" })],
      ["2027-02-10", end("b", "2027-02-10")],
    ],
    until: "2027-04-01",
  },
  {
    name: "is renewed after going on past its last day: the new one's first day ends it",
    open: [["2027-01-01", "2027-03-14"]],
    // February 1 to 14, then a month of the new one.
    payments: [
      ["a", "2027-01-31", 800],
      ["a", "2027-02-14", 400],
      ["b", "2027-03-14", 1000],
    ],
    steps: [
      ["2027-01-01", give("a", JANUARY)],
      ["2027-02-10", give("b", { from: "2027-02-15", price: 500, to: "2027-12-31" })],
      ["2027-03-14", end("b", "2027-03-14")],
    ],
    until: "2027-05-01",
  },
  {
    name: "is replaced in the middle of a month",
    open: [["2027-01-01", "2027-02-28"]],
    // 800 × 20 ÷ 31, a whole month from January 21, then 1000 × 8 ÷ 28.
    payments: [
      ["a", "2027-01-20", 516],
      ["b", "2027-02-20", 1000],
      ["b", "2027-02-28", 286],
    ],
    steps: [
      ["2027-01-01", give("a", YEAR)],
      ["2027-01-15", give("b", { from: "2027-01-21", price: 500, to: "2027-12-31" })],
      ["2027-02-28", end("b", "2027-02-28")],
    ],
    until: "2027-04-01",
  },
  {
    name: "keeps going when what would replace it is taken back before it began",
    open: [["2027-01-01", "2027-03-10"]],
    payments: [
      ["a", "2027-01-31", 800],
      ["a", "2027-02-28", 800],
      ["a", "2027-03-10", 258],
    ],
    steps: [
      ["2027-01-01", give("a", YEAR)],
      ["2027-01-20", give("b", { from: "2027-02-15", price: 500, to: "2027-12-31" })],
      ["2027-02-05", end("b", "2027-02-05")],
      ["2027-03-10", end("a", "2027-03-10")],
    ],
    until: "2027-05-01",
  },
  {
    name: "is still asked for every installment when what would replace it is taken back",
    open: [["2027-01-01", "2027-03-31"]],
    payments: [
      ["a", "2027-01-31", 10_000],
      ["a", "2027-02-28", 10_000],
      ["a", "2027-03-31", 10_000],
    ],
    steps: [
      ["2027-01-01", give("a", { ...FLAT, from: "2027-01-01", price: 30_000, to: "2027-03-31" })],
      ["2027-01-10", give("b", { from: "2027-02-01", price: 500, to: "2027-06-30" })],
      ["2027-01-20", end("b", "2027-01-20")],
      ["2027-03-31", end("a", "2027-03-31")],
    ],
    until: "2027-05-01",
  },
  {
    name: "keeps the last day our team chose when what would replace it is taken back",
    open: [["2027-01-01", "2027-03-31"]],
    payments: [
      ["a", "2027-01-31", 800],
      ["a", "2027-02-28", 800],
      ["a", "2027-03-31", 800],
    ],
    steps: [
      ["2027-01-01", give("a", YEAR)],
      ["2027-01-03", end("a", "2027-03-31")],
      ["2027-01-10", give("b", { from: "2027-02-01", price: 500, to: "2027-06-30" })],
      ["2027-01-20", end("b", "2027-01-20")],
    ],
    until: "2027-05-01",
  },
  {
    name: "waits to start when another is agreed, which takes it back for good",
    open: [["2027-01-01", "2027-02-28"]],
    // "b" is $100 for February, and never asked for, though its first day passed.
    payments: [
      ["a", "2027-01-31", 800],
      ["a", "2027-02-14", 400],
      ["c", "2027-02-28", 500],
    ],
    steps: [
      ["2027-01-01", give("a", YEAR)],
      ["2027-01-05", give("b", { ...FLAT, from: "2027-02-01", to: "2027-02-28" })],
      ["2027-01-06", give("c", { from: "2027-02-15", price: 500, to: "2027-12-31" })],
      ["2027-01-08", refuseToReceive("b", "2027-02-28")],
      ["2027-02-28", end("c", "2027-02-28")],
    ],
    until: "2027-04-01",
  },
  {
    name: "goes on past its last day, and can't be ended after the next one starts",
    open: [["2027-01-12", "2027-03-13"]],
    // A month of "a", two days of the next (1000 × 2 ÷ 28), then a month of "b".
    payments: [
      ["a", "2027-02-11", 1000],
      ["a", "2027-02-13", 71],
      ["b", "2027-03-13", 800],
    ],
    steps: [
      ["2027-01-12", give("a", { from: "2027-01-12", price: 500, to: "2027-01-25" })],
      ["2027-01-28", give("b", { from: "2027-02-14", to: "2027-04-04" })],
      ["2027-01-30", refuseToEnd("a", "2027-02-20")],
      ["2027-03-13", end("b", "2027-03-13")],
    ],
    until: "2027-05-01",
  },
  {
    name: "paid early, then loses all its days to one from a day that passed",
    open: [["2027-01-01", "2027-01-20"]],
    // "b" is for nothing, and what came for "a" stays, once.
    payments: [["a", "2027-01-31", 10_000]],
    steps: [
      ["2027-01-04", give("a", { from: "2027-01-04", to: "2027-01-31", ...FLAT })],
      ["2027-01-05", receive("a", "2027-01-31")],
      ["2027-01-10", give("b", { from: "2027-01-01", price: null, to: "2027-12-31" })],
      ["2027-01-20", end("b", "2027-01-20")],
    ],
    until: "2027-03-01",
  },
  {
    name: "can't be paid for a quarter before its last month is counted",
    open: [["2027-01-01", "2027-06-30"]],
    payments: [
      ["a", "2027-03-31", 2400],
      ["a", "2027-06-30", 2400],
    ],
    steps: [
      ["2027-01-01", give("a", { every: 3, from: "2027-01-01", to: "2027-06-30" })],
      ["2027-02-01", refuseToReceive("a", "2027-03-31")],
      ["2027-03-31", refuseToReceive("a", "2027-03-31")],
      ["2027-04-01", receive("a", "2027-03-31")],
      ["2027-06-30", end("a", "2027-06-30")],
    ],
    until: "2027-08-01",
  },
  {
    name: "can't be paid at once before its last month is counted",
    open: [["2027-01-01", "2027-03-31"]],
    payments: [["a", "2027-03-31", 2400]],
    steps: [
      ["2027-01-01", give("a", { every: null, from: "2027-01-01", to: "2027-03-31" })],
      ["2027-03-31", refuseToReceive("a", "2027-03-31")],
      ["2027-03-31", end("a", "2027-03-31")],
      ["2027-04-01", receive("a", "2027-03-31")],
    ],
    until: "2027-05-01",
  },
  {
    name: "pays every three months: two payments in six months",
    open: [["2027-01-01", "2027-06-30"]],
    payments: [
      ["a", "2027-03-31", 2400],
      ["a", "2027-06-30", 2400],
    ],
    steps: [
      ["2027-01-01", give("a", { every: 3, from: "2027-01-01", to: "2027-06-30" })],
      ["2027-06-30", end("a", "2027-06-30")],
    ],
    until: "2027-08-01",
  },
  {
    name: "pays twice a year for eight months",
    open: [["2027-01-01", "2027-08-31"]],
    payments: [
      ["a", "2027-06-30", 4800],
      ["a", "2027-08-31", 1600],
    ],
    steps: [
      ["2027-01-01", give("a", { every: 6, from: "2027-01-01", to: "2027-08-31" })],
      ["2027-08-31", end("a", "2027-08-31")],
    ],
    until: "2027-10-01",
  },
  {
    name: "pays for each person at once, when everybody's days are known",
    open: [["2027-01-01", "2027-03-31"]],
    payments: [["a", "2027-03-31", 2400]],
    steps: [
      ["2027-01-01", give("a", { every: null, from: "2027-01-01", to: "2027-03-31" })],
      ["2027-03-31", end("a", "2027-03-31")],
    ],
    until: "2027-05-01",
  },
  {
    name: "is replaced inside a quarter: months already counted are still asked for, once",
    open: [["2027-01-01", "2027-04-10"]],
    // January and February, 1600, with 800 × 10 ÷ 31.
    payments: [
      ["a", "2027-03-10", 1858],
      ["b", "2027-04-10", 1000],
    ],
    steps: [
      ["2027-01-01", give("a", { every: 3, from: "2027-01-01", to: "2027-06-30" })],
      ["2027-03-10", give("b", { from: "2027-03-11", price: 500, to: "2027-12-31" })],
      ["2027-04-10", end("b", "2027-04-10")],
    ],
    until: "2027-06-01",
  },
  {
    name: "asks for AI apart when a last payment was received already",
    open: [["2027-01-01", "2027-01-31"]],
    payments: [
      ["a", "2027-01-31", 10_000],
      ["a", "2027-01-31", 10],
    ],
    steps: [
      ["2027-01-01", give("a", { ...JANUARY, ...FLAT })],
      ["2027-01-15", spend(100_000)],
      ["2027-01-31", receive("a", "2027-01-31")],
      ["2027-01-31", end("a", "2027-01-31")],
    ],
    until: "2027-03-01",
  },
  {
    name: "paid early, then ends early: what came is on its last bill",
    open: [["2027-01-01", "2027-01-15"]],
    payments: [["a", "2027-01-31", 10_000]],
    steps: [
      ["2027-01-01", give("a", { ...JANUARY, ...FLAT })],
      ["2027-01-05", receive("a", "2027-01-31")],
      ["2027-01-15", end("a", "2027-01-15")],
    ],
    until: "2027-03-01",
  },
  {
    name: "paid early for a month another contract takes the place of",
    open: [["2027-01-01", "2027-02-28"]],
    // $300 in three installments, of which the second came before the new one was agreed.
    payments: [
      ["a", "2027-01-31", 10_000],
      ["a", "2027-02-28", 10_000],
      ["b", "2027-02-28", 1000],
    ],
    steps: [
      ["2027-01-01", give("a", { ...FLAT, from: "2027-01-01", price: 30_000, to: "2027-03-31" })],
      ["2027-01-04", refuseToReceive("a", "2027-02-28")],
      ["2027-01-05", receive("a", "2027-01-31")],
      ["2027-01-06", receive("a", "2027-02-28")],
      ["2027-01-10", give("b", { from: "2027-02-01", price: 500, to: "2027-12-31" })],
      ["2027-02-28", end("b", "2027-02-28")],
    ],
    until: "2027-04-01",
  },
  {
    name: "paid before its first day, then never starts: what came is still among the bills",
    open: [],
    payments: [["a", "2027-02-28", 10_000]],
    steps: [
      ["2027-01-01", give("a", { from: "2027-02-01", to: "2027-02-28", ...FLAT })],
      ["2027-01-05", receive("a", "2027-02-28")],
      ["2027-01-10", end("a", "2027-01-10")],
    ],
    until: "2027-03-01",
  },
  {
    name: "asks for AI apart, and what's received late changes nothing",
    open: [["2027-01-01", "2027-02-28"]],
    payments: [
      ["a", "2027-01-31", 5000],
      ["a", "2027-01-31", 10],
      ["a", "2027-02-28", 5000],
    ],
    steps: [
      ["2027-01-01", give("a", { ...FLAT, from: "2027-01-01", to: "2027-02-28" })],
      ["2027-01-15", spend(100_000)],
      ["2027-02-10", receive("a", "2027-01-31")],
      ["2027-02-11", receive("a", "2027-01-31")],
      ["2027-02-28", end("a", "2027-02-28")],
    ],
    until: "2027-04-01",
  },
  {
    name: "ends inside a fixed quarter: the later installment goes, and the AI on it stays",
    open: [["2027-01-01", "2027-03-15"]],
    payments: [
      ["a", "2027-01-31", 5000],
      ["a", "2027-03-15", 60],
    ],
    steps: [
      ["2027-01-01", give("a", { ...FLAT, every: 3, from: "2027-01-01", to: "2027-06-30" })],
      ["2027-01-15", spend(100_000)],
      ["2027-01-20", receive("a", "2027-01-31")],
      ["2027-02-10", spend(200_000)],
      ["2027-03-10", spend(300_000)],
      ["2027-03-12", end("a", "2027-03-15")],
    ],
    until: "2027-05-01",
  },
  {
    name: "adds only the AI past what's inside the price",
    open: [["2027-01-01", "2027-01-31"]],
    payments: [["a", "2027-01-31", 1000]],
    steps: [
      ["2027-01-01", give("a", { ...JANUARY, aiInside: 300 })],
      ["2027-01-15", spend(5_000_000)],
      ["2027-01-31", end("a", "2027-01-31")],
    ],
    until: "2027-03-01",
  },
  {
    name: "tries it for nothing, then pays",
    open: [["2027-01-01", "2027-02-28"]],
    payments: [["b", "2027-02-28", 800]],
    steps: [
      ["2027-01-01", give("a", { ...JANUARY, price: null })],
      ["2027-01-10", spend(100_000)],
      ["2027-01-25", give("b", { from: "2027-02-01", to: "2027-12-31" })],
      ["2027-02-28", end("b", "2027-02-28")],
    ],
    until: "2027-04-01",
  },
  {
    name: "begins on a day that passed months ago",
    open: [["2027-01-01", "2027-03-31"]],
    payments: [
      ["a", "2027-01-31", 800],
      ["a", "2027-02-28", 800],
      ["a", "2027-03-31", 800],
    ],
    steps: [
      ["2027-03-05", give("a", YEAR)],
      ["2027-03-31", end("a", "2027-03-31")],
    ],
    until: "2027-05-01",
  },
  {
    name: "has one person, who's free",
    open: [["2027-01-01", "2027-01-31"]],
    steps: [
      ["2027-01-01", give("a", JANUARY)],
      ["2027-01-31", end("a", "2027-01-31")],
    ],
    until: "2027-03-01",
    world: { people: ["Ada"] },
  },
  {
    name: "has somebody who comes, leaves and comes back, on the first and the last day too",
    open: [["2027-01-01", "2027-01-31"]],
    // 62 days of two people and 7 + 1 of Sam's, at 400 ÷ 31.
    payments: [["a", "2027-01-31", 903]],
    steps: [
      ["2027-01-01", give("a", JANUARY)],
      ["2027-01-03", ({ join }) => join("Sam", "2027-01-03")],
      ["2027-01-09", ({ leave }) => leave("Sam", "2027-01-09")],
      ["2027-01-31", ({ join }) => join("Sam", "2027-01-31")],
      ["2027-01-31", end("a", "2027-01-31")],
    ],
    until: "2027-03-01",
  },
  {
    name: "pays in reais, with AI at the month's rate",
    open: [["2027-01-01", "2027-01-31"]],
    payments: [["a", "2027-01-31", 4300]],
    steps: [
      ["2027-01-01", give("a", { ...JANUARY, price: 1900 })],
      ["2027-01-15", spend(1_000_000)],
      ["2027-01-31", end("a", "2027-01-31")],
    ],
    until: "2027-03-01",
    world: { country: "BR", timeZone: "America/Sao_Paulo" },
  },
  {
    name: "counts months where the day starts before ours, and the clocks change",
    open: [["2027-03-01", "2027-04-30"]],
    payments: [
      ["a", "2027-03-31", 900],
      ["a", "2027-04-30", 900],
    ],
    steps: [
      ["2027-03-01", give("a", { from: "2027-03-01", price: 450, to: "2027-04-30" })],
      ["2027-04-30", end("a", "2027-04-30")],
    ],
    until: "2027-06-01",
    world: { country: "DE", since: "2027-03-01", timeZone: "Europe/Berlin" },
  },
];

describe("every way a contract changes", () => {
  beforeEach(() => {
    vi.mocked(getStaffSessionUser).mockResolvedValue({ status: "ready", userId: STAFF } as Awaited<
      ReturnType<typeof getStaffSessionUser>
    >);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // oxlint-disable-next-line vitest/expect-expect -- `checkWay` expects.
  it.each(WAYS)("$name", (way) => checkWay(way, stripe), WALK_MS);
});
