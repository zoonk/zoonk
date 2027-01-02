import { beforeEach, describe, it, vi } from "vitest";
import { answerBilling } from "../../brands/billing/answer-billing";
import { billingAskSchema } from "../../brands/billing/billing-ask";
import { asStaff } from "../_test-utils/as-staff";
import { type PlanWorld } from "../_test-utils/plan-world";
import { type Way, card, checkWay, end, give, refuseToGive, spend } from "../_test-utils/walk-plan";

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

vi.mock("../../follow-ups/ask-api", () => ({
  askApi: async ({ input }: { input: unknown }) => answerBilling(billingAskSchema.parse(input)),
}));

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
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
 * Two people from January 1, at $5 a month each by card and $4 by contract. Every amount is worked out by hand:
 * 2 × price × days ÷ the month's days. A card has the day it ends on until midnight, which is on no bill when it's
 * past its month.
 */
const WAYS: Way[] = [
  {
    // Four days of January's 31, and then a whole month from the 8th.
    card: [129, 1000],
    free: ["2027-02-08"],
    name: "is paused by our team in Stripe, and resumed with another month",
    open: [
      ["2027-01-01", "2027-01-04"],
      ["2027-01-08", "2027-02-08"],
    ],
    paused: [["2027-01-05", "2027-01-07"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-05", ({ pauseCard }) => pauseCard()],
      ["2027-01-08", ({ resumeCard }) => resumeCard("now")],
      ["2027-01-10", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-03-15",
  },
  {
    // Four days, ten days of another month, and a whole one.
    card: [129, 323, 1000],
    free: ["2027-02-24"],
    name: "is paused twice, with another month each time, and every day is on one bill",
    open: [
      ["2027-01-01", "2027-01-04"],
      ["2027-01-08", "2027-01-17"],
      ["2027-01-24", "2027-02-24"],
    ],
    paused: [
      ["2027-01-05", "2027-01-07"],
      ["2027-01-18", "2027-01-23"],
    ],
    steps: [
      ["2027-01-01", card],
      ["2027-01-05", ({ pauseCard }) => pauseCard()],
      ["2027-01-08", ({ resumeCard }) => resumeCard("now")],
      ["2027-01-18", ({ pauseCard }) => pauseCard()],
      ["2027-01-24", ({ resumeCard }) => resumeCard("now")],
      ["2027-01-25", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-03-20",
  },
  {
    // 22 of the month's 31 days.
    card: [710],
    free: ["2027-02-01"],
    name: "is paused twice inside one month, and pays for neither",
    // copied-on-purpose: every case is written out whole, so its days read beside its name.
    open: [
      ["2027-01-01", "2027-01-04"],
      ["2027-01-08", "2027-01-17"],
      ["2027-01-24", "2027-02-01"],
    ],
    paused: [
      ["2027-01-05", "2027-01-07"],
      ["2027-01-18", "2027-01-23"],
    ],
    steps: [
      ["2027-01-01", card],
      ["2027-01-05", ({ pauseCard }) => pauseCard()],
      ["2027-01-08", ({ resumeCard }) => resumeCard("unchanged")],
      ["2027-01-18", ({ pauseCard }) => pauseCard()],
      ["2027-01-24", ({ resumeCard }) => resumeCard("unchanged")],
      ["2027-01-25", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-03-05",
  },
  {
    card: [1000],
    free: ["2027-02-01"],
    name: "pays by card and cancels: it ends with the month it paid",
    open: [["2027-01-01", "2027-02-01"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-03-05",
  },
  {
    card: [1000, 321],
    name: "pays by card and Stripe ends it in its second month",
    open: [["2027-01-01", "2027-02-09"]],
    steps: [
      ["2027-01-01", card],
      ["2027-02-09", ({ stopTrying }) => stopTrying()],
    ],
    until: "2027-04-05",
  },
  {
    card: [323, 968],
    free: ["2027-02-10"],
    name: "ends its card and pays by card again the same day, which the first one has",
    open: [["2027-01-01", "2027-02-10"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-10", ({ stopTrying }) => stopTrying()],
      ["2027-01-10", card],
      ["2027-01-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-03-15",
  },
  {
    card: [323],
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
    card: [645],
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
    // AI used on each side of the change is on the bill of its own day.
    card: [290, 20],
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
    card: [1000, 100],
    free: ["2027-02-01"],
    name: "uses AI on the day its canceled card ends, which no contract can have too",
    open: [["2027-01-01", "2027-02-10"]],
    payments: [["a", "2027-02-10", 257]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-10", ({ cancelCard }) => cancelCard()],
      ["2027-02-01", spend(1_000_000)],
      ["2027-02-01", refuseToGive({ from: "2027-02-01", to: "2027-12-31" })],
      ["2027-02-01", give("a", { aiInside: 100, from: "2027-02-02", to: "2027-12-31" })],
      ["2027-02-10", end("a", "2027-02-10")],
    ],
    until: "2027-04-01",
  },
  {
    card: [1000, 36],
    name: "is asked for the first day of a new month that Stripe told us of once a contract began",
    open: [["2027-01-01", "2027-02-10"]],
    payments: [["a", "2027-02-10", 257]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-16", give("a", { from: "2027-02-02", to: "2027-12-31" })],
      ["2027-01-31", ({ failStripe }) => failStripe(Number.POSITIVE_INFINITY)],
      ["2027-02-02", ({ failStripe }) => failStripe(0)],
      ["2027-02-10", end("a", "2027-02-10")],
    ],
    until: "2027-04-01",
  },
  {
    card: [1000, 20],
    free: ["2027-02-01"],
    name: "pays in two tabs, and we hear of the second one first: the first one stays",
    open: [["2027-01-01", "2027-02-01"]],
    steps: [
      ["2027-01-01", ({ payTwice }) => payTwice()],
      ["2027-01-02", spend(200_000)],
      ["2027-01-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-03-05",
  },
  {
    card: [161],
    name: "had a card from before we kept its first day, then a contract",
    open: [["2027-01-01", "2027-02-05"]],
    payments: [["a", "2027-02-05", 800]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-05", ({ forgetFirstDay }) => forgetFirstDay()],
      ["2027-01-05", refuseToGive({ from: "2027-01-05", to: "2027-12-31" })],
      ["2027-01-05", give("a", { from: "2027-01-06", to: "2027-12-31" })],
      ["2027-02-05", end("a", "2027-02-05")],
    ],
    until: "2027-04-01",
  },
  {
    card: [323],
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
    free: ["2027-02-01"],
    name: "keeps its card when the contract is taken back before it began",
    open: [["2027-01-01", "2027-02-01"]],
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
    free: ["2027-02-01"],
    name: "had canceled its card before a contract that's taken back: it's still canceled",
    open: [["2027-01-01", "2027-02-01"]],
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
    free: ["2027-02-15"],
    name: "ends its contract and pays by card days later",
    open: [
      ["2027-01-01", "2027-01-10"],
      ["2027-01-15", "2027-02-15"],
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
    card: [710],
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
    card: [323, 1000],
    free: ["2027-03-11"],
    name: "goes from a card to a contract and back to a card",
    open: [
      ["2027-01-01", "2027-02-10"],
      ["2027-02-11", "2027-03-11"],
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
    card: [1000, 250],
    name: "has a card that fails and is never paid: Stripe ends it two weeks later",
    open: [["2027-01-01", "2027-02-07"]],
    paused: [["2027-02-08", "2027-02-13"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-15", decline],
      ["2027-02-14", ({ stopTrying }) => stopTrying()],
    ],
    until: "2027-04-05",
  },
  {
    card: [1000, 893],
    free: ["2027-03-01"],
    name: "pays ten days after its card failed, and hears that it failed after that",
    open: [
      ["2027-01-01", "2027-02-07"],
      ["2027-02-11", "2027-03-01"],
    ],
    paused: [["2027-02-08", "2027-02-10"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-15", decline],
      ["2027-02-11", pay],
      ["2027-02-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-04-05",
  },
  {
    // A whole January, and 22 of February's 28 days: neither the ones its card closed nor the ones we paused.
    card: [1000, 786],
    free: ["2027-03-01"],
    name: "has a card that failed and was paid, and our team pauses it in the same month",
    open: [
      ["2027-01-01", "2027-02-07"],
      ["2027-02-11", "2027-02-14"],
      ["2027-02-18", "2027-03-01"],
    ],
    paused: [
      ["2027-02-08", "2027-02-10"],
      ["2027-02-15", "2027-02-17"],
    ],
    steps: [
      ["2027-01-01", card],
      ["2027-01-31", decline],
      ["2027-02-11", pay],
      ["2027-02-15", ({ pauseCard }) => pauseCard()],
      ["2027-02-18", ({ resumeCard }) => resumeCard("unchanged")],
      ["2027-02-20", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-04-05",
  },
  {
    card: [1000, 1000],
    free: ["2027-03-01"],
    name: "pays on the last day before it closes, as if it never failed",
    open: [["2027-01-01", "2027-03-01"]],
    steps: [
      ["2027-01-01", card],
      ["2027-01-15", decline],
      ["2027-02-07", pay],
      ["2027-02-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-04-05",
  },
  {
    card: [1000, 893, 903],
    free: ["2027-04-01"],
    name: "has a card that fails two months in a row, and pays ten days later each time",
    open: [
      ["2027-01-01", "2027-02-07"],
      ["2027-02-11", "2027-03-07"],
      ["2027-03-11", "2027-04-01"],
    ],
    paused: [
      ["2027-02-08", "2027-02-10"],
      ["2027-03-08", "2027-03-10"],
    ],
    steps: [
      ["2027-01-01", card],
      ["2027-01-15", decline],
      ["2027-02-11", pay],
      ["2027-02-15", decline],
      ["2027-03-11", pay],
      ["2027-03-15", ({ cancelCard }) => cancelCard()],
    ],
    until: "2027-05-05",
  },
  {
    card: [1000, 250, 871],
    free: ["2027-04-01"],
    name: "pays a month later: the new month gives it no other week",
    open: [
      ["2027-01-01", "2027-02-07"],
      ["2027-03-05", "2027-04-01"],
    ],
    paused: [["2027-02-08", "2027-03-04"]],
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
  beforeEach(() => asStaff(STAFF));

  // oxlint-disable-next-line vitest/expect-expect -- `checkWay` expects.
  it.each(WAYS)("$name", (way) => checkWay(way, stripe), WALK_MS);
});
