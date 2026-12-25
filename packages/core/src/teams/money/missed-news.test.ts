import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { describe, expect, it, vi } from "vitest";
import { syncCompanySubscription } from "../../brands/billing/handle-company-event";
import { type PlanWorld, makePlanWorld } from "../_test-utils/plan-world";

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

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
  close: ({ close }: PlanWorld) => close(),
  pause: ({ fake }: PlanWorld, id: string) => fake.pause(id),
  renew: ({ fake }: PlanWorld, id: string) => fake.turnClock(id),
  restart: ({ fake }: PlanWorld, id: string) => fake.resume(id, "now"),
  resume: ({ fake }: PlanWorld, id: string) => fake.resume(id, "unchanged"),
} as const;

type Step = readonly [string, keyof typeof STEPS];

/**
 * Two people at $5 a month from April 1 at half past eleven at night. A day of a month of 31 is 32 cents for both, and
 * one of 30 is 33. What each month asks for is worked out by hand.
 */
const WAYS: { asked: number[]; name: string; steps: Step[]; until: string }[] = [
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
];

/**
 * Every way to hear of each step, or not. Our job finds whatever is left. Once we know of a pause nobody gets in until
 * we know that it's over, and nobody pays for those days either, so hearing of a pause alone isn't among them.
 */
function listHeard(steps: readonly Step[]): boolean[][] {
  const ways = Array.from({ length: 2 ** steps.length }, (_, way) =>
    steps.map((__, step) => Math.floor(way / 2 ** step) % 2 === 1),
  );

  return ways.filter((heard) =>
    steps.every(([, step], index) => step !== "pause" || !heard[index] || heard[index + 1]),
  );
}

async function walk({ steps, until }: (typeof WAYS)[number], heard: readonly boolean[]) {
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
  it.each(WAYS)("$name: it costs the same whatever we heard in time", async (way) => {
    const found: { asked: number[]; heard: boolean[] }[] = [];

    for (const heard of listHeard(way.steps)) {
      // oxlint-disable-next-line no-await-in-loop -- They share a clock.
      found.push({ asked: await walk(way, heard), heard });
    }

    expect(found).toStrictEqual(listHeard(way.steps).map((heard) => ({ asked: way.asked, heard })));
  });
});
