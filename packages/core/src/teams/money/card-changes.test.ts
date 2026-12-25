import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { type PlanWorld } from "../_test-utils/plan-world";
import { type Way, card, checkWay, end, give, refuseToGive, spend } from "../_test-utils/walk-plan";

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

const decline = ({ declineCard }: PlanWorld) => declineCard();
const pay = ({ payFailedCard }: PlanWorld) => payFailedCard();

const YEAR = { from: "2027-01-01", to: "2027-12-31" };

/**
 * Two people from January 1, at $5 a month each by card and $4 by contract. Stripe's months here have 30 days,
 * and every amount is worked out by hand: 2 × price × days ÷ the month's days.
 */
const WAYS: Way[] = [
  {
    card: [1000],
    name: "pays by card and cancels: it ends with the month it paid",
    open: [["2027-01-01", "2027-01-30"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-03-05",
  },
  {
    card: [1000, 333],
    closed: "2027-02-09",
    name: "pays by card and closes in its second month",
    open: [["2027-01-01", "2027-02-09"]],
    steps: [
      ["2027-01-01", card],
      ["2027-02-09", ({ endCard }) => endCard()],
    ],
    until: "2027-04-05",
  },
  {
    card: [333, 967],
    name: "ends its card and pays by card again the same day",
    open: [["2027-01-01", "2027-02-08"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-10", ({ endCard }) => endCard()],
      ["2027-01-10", card],
      ["2027-01-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-03-15",
  },
  {
    card: [333],
    name: "moves from a card to a contract the next day",
    open: [["2027-01-01", "2027-02-10"]],
    payments: [["a", "2027-02-10", 800]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-10", refuseToGive({ from: "2027-01-10", to: "2027-12-31" })],
      ["2027-01-10", give("a", { from: "2027-01-11", to: "2027-12-31" })],
      ["2027-02-10", end("a", "2027-02-10")],
    ],
    until: "2027-04-01",
  },
  {
    card: [667],
    name: "moves from a card to a contract that starts later, whatever it canceled before",
    open: [["2027-01-01", "2027-02-20"]],
    payments: [["a", "2027-02-20", 800]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-05", ({ cancelCard }) => cancelCard()],
      ["2027-01-11", give("a", { from: "2027-01-21", to: "2027-12-31" })],
      ["2027-02-20", end("a", "2027-02-20")],
    ],
    until: "2027-04-01",
  },
  {
    // $3 for nine days, and AI used on each side of the change is on the bill of its own day.
    card: [300, 20],
    name: "has the AI of each day on the bill of the plan it had that day",
    open: [["2027-01-01", "2027-02-09"]],
    payments: [["a", "2027-02-09", 800]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-05", spend(200_000)],
      ["2027-01-09", refuseToGive({ from: "2027-01-05", to: "2027-12-31" })],
      ["2027-01-09", give("a", { aiInside: 100, from: "2027-01-10", to: "2027-12-31" })],
      ["2027-01-15", spend(1_000_000)],
      ["2027-02-09", end("a", "2027-02-09")],
    ],
    until: "2027-04-01",
  },
  {
    card: [333],
    name: "never comes back when Stripe didn't hear that a contract ended it, and that contract ended too",
    open: [["2027-01-01", "2027-01-11"]],
    payments: [["a", "2027-01-11", 26]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-10", give("a", { from: "2027-01-11", to: "2027-12-31" })],
      ["2027-01-10", ({ failStripe }) => failStripe(1)],
      ["2027-01-11", end("a", "2027-01-11")],
    ],
    until: "2027-03-05",
  },
  {
    card: [1000],
    name: "keeps its card when the contract is taken back before it began",
    open: [["2027-01-01", "2027-01-30"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-05", give("a", { from: "2027-01-21", to: "2027-12-31" })],
      ["2027-01-10", end("a", "2027-01-10")],
      ["2027-01-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-03-05",
  },
  {
    card: [1000],
    name: "had canceled its card before a contract that's taken back: it's still canceled",
    open: [["2027-01-01", "2027-01-30"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-03", ({ cancelCard }) => cancelCard()],
      ["2027-01-05", give("a", { from: "2027-01-21", to: "2027-12-31" })],
      ["2027-01-10", end("a", "2027-01-10")],
    ],
    until: "2027-03-05",
  },
  {
    card: [1000],
    name: "ends its contract and pays by card days later",
    open: [
      ["2027-01-01", "2027-01-10"],
      ["2027-01-15", "2027-02-13"],
    ],
    payments: [["a", "2027-01-10", 258]],
    steps: [
      ["2027-01-01", give("a", YEAR)],
      ["2027-01-10", end("a", "2027-01-10")],
      ["2027-01-15", card],
      ["2027-01-20", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-03-20",
  },
  {
    card: [733],
    name: "pays by card until a contract that was agreed before",
    open: [["2027-01-10", "2027-02-28"]],
    payments: [["a", "2027-02-28", 800]],
    steps: [
      ["2027-01-05", give("a", { from: "2027-02-01", to: "2027-12-31" })],
      ["2027-01-10", card],
      ["2027-02-28", end("a", "2027-02-28")],
    ],
    until: "2027-04-01",
  },
  {
    card: [333, 1000],
    name: "goes from a card to a contract and back to a card",
    open: [
      ["2027-01-01", "2027-02-10"],
      ["2027-02-11", "2027-03-12"],
    ],
    payments: [["a", "2027-02-10", 800]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-10", give("a", { from: "2027-01-11", to: "2027-12-31" })],
      ["2027-02-10", end("a", "2027-02-10")],
      ["2027-02-11", card],
      ["2027-02-20", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-04-15",
  },
  {
    card: [1000, 233],
    name: "has a card that fails and is never paid: Stripe ends it two weeks later",
    open: [["2027-01-01", "2027-02-06"]],
    paused: [["2027-02-07", "2027-02-13"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-15", decline],
      ["2027-02-14", ({ stopTrying }) => stopTrying()],
    ],
    until: "2027-04-05",
  },
  {
    card: [1000, 900],
    name: "pays ten days after its card failed, and hears that it failed after that",
    open: [
      ["2027-01-01", "2027-02-06"],
      ["2027-02-10", "2027-03-01"],
    ],
    paused: [["2027-02-07", "2027-02-09"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-15", decline],
      ["2027-02-10", pay],
      ["2027-02-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-04-05",
  },
  {
    card: [1000, 1000],
    name: "pays on the last day before it closes, as if it never failed",
    open: [["2027-01-01", "2027-03-01"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-15", decline],
      ["2027-02-06", pay],
      ["2027-02-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-04-05",
  },
  {
    card: [1000, 900, 900],
    name: "has a card that fails two months in a row, and pays ten days later each time",
    open: [
      ["2027-01-01", "2027-02-06"],
      ["2027-02-10", "2027-03-08"],
      ["2027-03-12", "2027-03-31"],
    ],
    paused: [
      ["2027-02-07", "2027-02-09"],
      ["2027-03-09", "2027-03-11"],
    ],
    steps: [
      ["2027-01-01", card],
      ["2027-01-15", decline],
      ["2027-02-10", pay],
      ["2027-02-15", decline],
      ["2027-03-12", pay],
      ["2027-03-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-05-05",
  },
  {
    card: [1000, 233, 900],
    name: "pays a month later: the new month gives it no other week",
    open: [
      ["2027-01-01", "2027-02-06"],
      ["2027-03-05", "2027-03-31"],
    ],
    paused: [["2027-02-07", "2027-03-04"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-15", decline],
      ["2027-03-05", pay],
      ["2027-03-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-05-05",
  },
];

describe("every way a card's plan changes", () => {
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
