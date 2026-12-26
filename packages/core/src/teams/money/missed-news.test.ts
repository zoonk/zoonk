import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { answerBilling } from "../../brands/billing/answer-billing";
import { billingAskSchema } from "../../brands/billing/billing-ask";
import { syncCompanySubscription } from "../../brands/billing/handle-company-event";
import { asStaff } from "../_test-utils/as-staff";
import { type PlanWorld, makePlanWorld } from "../_test-utils/plan-world";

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

const STAFF = "01a2a55d-0000-7000-8000-000000000001";
const NEW_YORK = "America/New_York";
const MINUTE_MS = 60_000;

/** A moment in New York, as `05-02 00:06`. */
function toMoment(at: string): Date {
  const [day = "", time = ""] = at.split(" ");
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const localDate = new Date(`2027-${day}T00:00:00Z`);
  const start = getStartOfLocalDay({ localDate, timeZone: NEW_YORK }).getTime();
  return new Date(start + (hours * 60 + minutes) * MINUTE_MS);
}

/** What happens to a card in Stripe, whether or not anybody tells us. */
const STEPS = {
  agree: ({ agree }: PlanWorld) => agree("next", { from: "2027-04-11", to: "2028-04-10" }),
  cancel: ({ cancelCard }: PlanWorld) => cancelCard(),
  close: ({ close }: PlanWorld) => close(),
  look: ({ runJob }: PlanWorld) => runJob(),
  pause: ({ fake }: PlanWorld, id: string) => fake.pause(id),
  renew: ({ fake }: PlanWorld, id: string) => fake.turnClock(id),
  restart: ({ fake }: PlanWorld, id: string) => fake.resume(id, "now"),
  resume: ({ fake }: PlanWorld, id: string) => fake.resume(id, "unchanged"),
  stop: ({ fake }: PlanWorld, id: string) => fake.client.subscriptions.cancel(id),
} as const;

type Step = readonly [string, keyof typeof STEPS];

/**
 * Two people at $5 a month from April 1 at half past eleven at night. A day of a month of 31 is 32 cents for both, and
 * one of 30 is 33. What each month asks for is worked out by hand.
 */
type Way = { asked: number[]; name: string; steps: Step[]; until: string };

const WAYS: Way[] = [
  {
    // May 1 alone, then a month from May 2.
    asked: [1000, 32, 1000],
    name: "renews, and starts again with another month just after midnight",
    steps: [
      ["05-01 23:30", "renew"],
      ["05-02 00:06", "pause"],
      ["05-02 00:15", "restart"],
    ],
    until: "06-02 00:20",
  },
  {
    // May 1 to 4, and a month from the 8th.
    asked: [1000, 129, 1000],
    name: "renews, is paused for three days and starts another month",
    steps: [
      ["05-01 23:30", "renew"],
      ["05-05 09:00", "pause"],
      ["05-08 09:00", "restart"],
    ],
    until: "06-08 09:05",
  },
  {
    // May 1 to 4, then the 8th to the 11th, and a month from the 20th.
    asked: [1000, 129, 129, 1000],
    name: "starts another month twice",
    steps: [
      ["05-01 23:30", "renew"],
      ["05-05 09:00", "pause"],
      ["05-08 09:00", "restart"],
      ["05-12 09:00", "pause"],
      ["05-20 09:00", "restart"],
    ],
    until: "06-20 09:05",
  },
  {
    // 27 of May's 31 days, and a whole June.
    asked: [1000, 871, 1000],
    name: "goes on with the month it was in, and renews",
    steps: [
      ["05-01 23:30", "renew"],
      ["05-05 09:00", "pause"],
      ["05-09 09:00", "resume"],
      ["06-01 23:30", "renew"],
    ],
    until: "07-01 23:35",
  },
  {
    // 30 of May's 31 days. On June 1 the pause is older than what Stripe keeps.
    asked: [1000, 968, 1000],
    name: "is paused for a few minutes around the first midnight of a long month",
    steps: [
      ["05-01 23:30", "renew"],
      ["05-01 23:48", "pause"],
      ["05-02 00:06", "resume"],
      ["05-02 00:18", "look"],
      ["06-01 23:30", "renew"],
    ],
    until: "07-01 23:35",
  },
  {
    // Ten days of April, then four from the 15th, the 18th included since it closed that morning.
    asked: [333, 133],
    name: "starts another month, and its company closes days later",
    steps: [
      ["04-11 09:00", "pause"],
      ["04-15 09:00", "restart"],
      ["04-18 09:00", "close"],
    ],
    until: "06-01 09:00",
  },
  ...(["agree", "close", "stop"] as const).flatMap((ends): Way[] => [
    {
      // April 1 to 4, and the 8th to the 10th.
      asked: [233],
      name: `is paused for three days in its last month, which ends with "${ends}"`,
      steps: [
        ["04-05 09:00", "pause"],
        ["04-08 09:00", "resume"],
        ["04-09 09:00", "look"],
        ["04-10 09:00", ends],
      ],
      until: "06-01 09:00",
    },
    {
      // All ten days but the 5th.
      asked: [300],
      name: `is paused for a few minutes around midnight, and ends with "${ends}"`,
      steps: [
        ["04-05 23:48", "pause"],
        ["04-06 00:06", "resume"],
        ["04-06 00:18", "look"],
        ["04-10 09:00", ends],
      ],
      until: "06-01 09:00",
    },
    {
      // April 1 to 4, the 9th and the 10th. Our job sees it a little late, on the next day.
      asked: [200],
      name: `is paused just before midnight, seen just after it, and ends with "${ends}"`,
      steps: [
        ["04-05 23:48", "pause"],
        ["04-06 00:18", "look"],
        ["04-09 09:00", "resume"],
        ["04-10 09:00", ends],
      ],
      until: "06-01 09:00",
    },
    {
      // April 1 to 4.
      asked: [133],
      name: `is paused and never resumed, and ends with "${ends}"`,
      steps: [
        ["04-05 09:00", "pause"],
        ["04-10 09:00", ends],
      ],
      until: "06-01 09:00",
    },
  ]),
  {
    // 27 of April's 30 days. The day it ends on is free, past its month.
    asked: [900],
    name: "is paused for three days in the month it was canceled for",
    steps: [
      ["04-05 09:00", "pause"],
      ["04-08 09:00", "resume"],
      ["04-20 09:00", "cancel"],
      ["05-01 23:30", "renew"],
    ],
    until: "06-01 09:00",
  },
];

/**
 * Every way to hear of each step, or not. Our job finds whatever is left. Once we know of a pause nobody gets in until
 * we know that it's over, and nobody pays for those days either, so hearing of a pause alone isn't among them.
 */
function listHeard(steps: readonly Step[]): boolean[][] {
  const ways = Array.from({ length: 2 ** steps.length }, (_, way) =>
    steps.map((__, step) => Math.floor(way / 2 ** step) % 2 === 1),
  );

  return ways.filter((heard) => {
    let isKnown = false;

    return steps.every(([, step], index) => {
      // Our job sees what there is, and nobody has to tell it.
      if (step === "look") {
        isKnown = steps[index - 1]?.[1] === "pause";
        return heard[index] === false;
      }

      if (step === "restart" || step === "resume") {
        const isMissed = isKnown && !heard[index];
        isKnown = false;
        return !isMissed;
      }

      isKnown = step === "pause" && heard[index] === true;
      return true;
    });
  });
}

async function walk({ steps, until }: Way, heard: readonly boolean[]) {
  const world = await makePlanWorld({ since: "2027-04-01" });
  stripe.client = world.fake.client;
  vi.setSystemTime(toMoment("04-01 23:30"));
  await world.payByCard();
  const id = String(world.fake.rows.subscriptions[0]?.id);

  for (const [index, [at, step]] of steps.entries()) {
    vi.setSystemTime(toMoment(at));
    // oxlint-disable-next-line no-await-in-loop -- Days come one after the other.
    await STEPS[step](world, id);

    if (heard[index]) {
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await syncCompanySubscription(id);
    }
  }

  vi.setSystemTime(Date.now() + 9 * MINUTE_MS);
  await world.runJob();
  await world.hearAgain();
  vi.setSystemTime(toMoment(until));
  await world.passHour();
  const { card } = await world.readAsked();
  return card.toSorted((a, b) => a.from.localeCompare(b.from)).map(({ cents }) => cents);
}

describe("a card whose months moved in Stripe", () => {
  beforeEach(() => asStaff(STAFF));

  it.each(WAYS)("$name: it costs the same whatever we heard in time", async (way) => {
    const found: { asked: number[]; heard: boolean[] }[] = [];

    for (const heard of listHeard(way.steps)) {
      // oxlint-disable-next-line no-await-in-loop -- They share a clock.
      found.push({ asked: await walk(way, heard), heard });
    }

    expect(found).toStrictEqual(listHeard(way.steps).map((heard) => ({ asked: way.asked, heard })));
  });
});
