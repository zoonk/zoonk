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
  /** When it stops. Null for a test with no clock and no last day. */
  endsAt: Date | null;
  seenAt: Date;
};

/** `Work.place` of a test on a screen: when its page was last heard from. */
const placeSchema = z.object({ awayMs: z.number().default(0), seenAt: z.coerce.date() });

export function readClock({
  endsAt,
  place,
  startedAt,
}: Pick<Work, "endsAt" | "place" | "startedAt">): TestClock {
  const { awayMs = 0, seenAt = startedAt } = placeSchema.safeParse(place).data ?? {};
  return { awayMs, endsAt, seenAt };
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
  const own = minutes === null ? null : new Date(now.getTime() + minutes * MS_PER_MINUTE);
  return { awayMs: 0, endsAt: earliest(own, closesAt), seenAt: now };
}

/**
 * The clock when the page is heard from again. Time nobody was there is given back, so a power cut costs a
 * student a minute and not the test, but never past the moment it closes for everyone. How long it was is
 * kept for the teacher, since a clock that waits can also be made to wait.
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
  const { awayMs, endsAt, seenAt } = clock;
  const away = now.getTime() - seenAt.getTime();

  if (!endsAt || away <= AWAY_AFTER_MS || seenAt > endsAt) {
    return { awayMs, endsAt, seenAt: now };
  }

  const back = new Date(endsAt.getTime() + away - AWAY_AFTER_MS);
  return { awayMs: awayMs + away, endsAt: earliest(back, closesAt), seenAt: now };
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
