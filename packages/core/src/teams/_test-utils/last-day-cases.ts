const PLANS = ["card", "contract"] as const;
const LEAVERS = ["a manager", "a learner", "another owner"] as const;
const STAYERS = ["nobody", "a manager", "a learner"] as const;

/** Its owner can't close a company while our team's contract is on. */
const EVENTS = {
  card: ["nothing", "its owner deletes their account", "its owner closes it", "Stripe ends it"],
  contract: ["nothing", "its owner deletes their account", "our team ends it today"],
} as const;

/** Around the midnight that ends the last day, and the job of 4 a.m. Our hourly job looks a quarter of an hour later. */
const TIMES = {
  "10 minutes after midnight": { day: 10, hour: 0.17 },
  "10 minutes before midnight": { day: 9, hour: 23.83 },
  "half an hour after the morning's job": { day: 10, hour: 4.7 },
  "half an hour before midnight": { day: 9, hour: 23.5 },
} as const;

const WHENS = [
  "half an hour before midnight",
  "10 minutes before midnight",
  "10 minutes after midnight",
  "half an hour after the morning's job",
] as const;

/** Midnight comes there hours before it does in UTC, and hours after. */
const ZONES = ["America/New_York", "Pacific/Honolulu", "Pacific/Kiritimati"] as const;

export type LastDayCase = {
  event: (typeof EVENTS)[keyof typeof EVENTS][number];
  /** Nothing of ours hears of it before our hourly job. */
  isLost: boolean;
  leaver: (typeof LEAVERS)[number];
  morning: "never runs" | "runs";
  plan: (typeof PLANS)[number];
  stayer: (typeof STAYERS)[number];
  time: (typeof WHENS)[number];
  timeZone: (typeof ZONES)[number];
};

export const LAST_DAY = 9;
export const FOUND_AFTER = 0.25;

const HOURS = 24;

export const whenOf = ({ time }: LastDayCase) => TIMES[time];

/** The day our side knows of it. */
export function foundOn(one: LastDayCase): number {
  const { day, hour } = whenOf(one);
  return one.isLost && hour + FOUND_AFTER >= HOURS ? day + 1 : day;
}

const canBeLost = (event: LastDayCase["event"]) =>
  event === "its owner deletes their account" || event === "Stripe ends it";

export function listLastDayCases(): LastDayCase[] {
  return PLANS.flatMap((plan) =>
    EVENTS[plan].flatMap((event) =>
      (canBeLost(event) ? [false, true] : [false]).flatMap((isLost) =>
        LEAVERS.flatMap((leaver) =>
          STAYERS.flatMap((stayer) =>
            (event === "nothing" ? WHENS.slice(0, 1) : WHENS).flatMap((time) =>
              (["runs", "never runs"] as const).flatMap((morning) =>
                ZONES.map((timeZone) => ({
                  event,
                  isLost,
                  leaver,
                  morning,
                  plan,
                  stayer,
                  time,
                  timeZone,
                })),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

export const nameLastDayCase = (one: LastDayCase) =>
  [
    `a ${one.plan} in ${one.timeZone}`,
    `the last day of ${one.leaver}, and ${one.stayer} stays`,
    `${one.event}${one.isLost ? ", and nothing tells us" : ""}, ${one.time}`,
    `the morning's job ${one.morning}`,
  ].join(": ");
