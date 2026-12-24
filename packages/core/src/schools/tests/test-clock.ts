import { type Work } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { z } from "zod";
import { BEAT_MS } from "./test-rules";

/** Silence longer than this is a power cut, a closed lid or a lost line. The clock waits for it. */
const AWAY_AFTER_MS = 3 * BEAT_MS;
/** For an answer sent in time over a slow line. */
const GRACE_MS = MS_PER_MINUTE;

export type TestClock = {
  /** How long nobody was there in all, for whoever reads the test. */
  awayMs: number;
  /** How much more of that can still be given back: at first, as long as the test itself. */
  backMs: number;
  /** When it stops. Null for a test with no clock and no last day. */
  endsAt: Date | null;
  seenAt: Date;
};

/** `Work.place` of a test on a screen: when its page was last heard from. */
const placeSchema = z.object({
  awayMs: z.number().default(0),
  backMs: z.number().default(0),
  seenAt: z.coerce.date(),
});

export function readClock({
  endsAt,
  place,
  startedAt,
}: Pick<Work, "endsAt" | "place" | "startedAt">): TestClock {
  const { awayMs = 0, backMs = 0, seenAt = startedAt } = placeSchema.safeParse(place).data ?? {};
  return { awayMs, backMs, endsAt, seenAt };
}

export function startClock({
  closesAt,
  minutes,
  now,
}: {
  /** When the test closes for everyone. */
  closesAt: Date | null;
  minutes: number | null;
  now: Date;
}): TestClock {
  const lasts = (minutes ?? 0) * MS_PER_MINUTE;
  const own = minutes === null ? null : new Date(now.getTime() + lasts);
  return { awayMs: 0, backMs: lasts, endsAt: earliest(own, closesAt), seenAt: now };
}

/**
 * The clock when the page is heard from again. Time nobody was there is given back, so a power cut costs a
 * student a minute and not the test. In all it gives back as much as the test lasts, and never goes past the
 * moment it closes for everyone: beyond that a teacher gives more time. How long it was is kept for them.
 */
export function moveClock({
  clock,
  closesAt,
  now,
}: {
  clock: TestClock;
  closesAt: Date | null;
  now: Date;
}): TestClock {
  const { awayMs, backMs, endsAt, seenAt } = clock;
  const away = now.getTime() - seenAt.getTime();

  if (!endsAt || away <= AWAY_AFTER_MS || seenAt > endsAt) {
    return { awayMs, backMs, endsAt, seenAt: now };
  }

  const given = Math.min(away - AWAY_AFTER_MS, backMs);
  const back = new Date(endsAt.getTime() + given);

  return {
    awayMs: awayMs + away,
    backMs: backMs - given,
    endsAt: earliest(back, closesAt),
    seenAt: now,
  };
}

/** When a try is over for good, once its last minute of grace has passed too. */
export function getLastMoment(endsAt: Date): Date {
  return new Date(endsAt.getTime() + GRACE_MS + 1);
}

export function isTimeUp({ endsAt }: Pick<TestClock, "endsAt">, now: Date): boolean {
  return endsAt !== null && now.getTime() > endsAt.getTime() + GRACE_MS;
}

/**
 * Whether a try on a screen is over by its clock, for one whose page never came back to say so. It stays
 * `started` in its row, since a student who comes back after a power cut goes on with it.
 */
export function isLeftOver({
  closesAt,
  now,
  work,
}: {
  closesAt: Date | null;
  now: Date;
  work: Pick<Work, "endsAt" | "place" | "startedAt" | "state">;
}): boolean {
  return (
    work.state === "started" && isTimeUp(moveClock({ clock: readClock(work), closesAt, now }), now)
  );
}

/** Whether a try counts: it was handed in, or its time ran out. */
export function isTryOver(tried: Parameters<typeof isLeftOver>[0]): boolean {
  return tried.work.state !== "started" || isLeftOver(tried);
}

function earliest(a: Date | null, b: Date | null): Date | null {
  return a && b ? new Date(Math.min(a.getTime(), b.getTime())) : (a ?? b);
}
