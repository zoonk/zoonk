import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";

/** How often a page with a test open says it's there. */
export const BEAT_MS = 20 * MS_PER_SECOND;
/** Silence longer than this is a power cut, a closed lid or a lost line. The clock waits for it. */
const AWAY_AFTER_MS = 3 * BEAT_MS;
/** For an answer sent in time over a slow line. */
const GRACE_MS = MS_PER_MINUTE;

export type TestClock = {
  /** When it stops. Null for a test with no clock and no last day. */
  endsAt: Date | null;
  seenAt: Date;
};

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
  return { endsAt: earliest(own, closesAt), seenAt: now };
}

/**
 * The clock when the page is heard from again. Time nobody was there is given back, so a power cut costs a
 * student a minute and not the test, but never past the moment it closes for everyone.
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
  const { endsAt, seenAt } = clock;
  const away = now.getTime() - seenAt.getTime();

  if (!endsAt || away <= AWAY_AFTER_MS || seenAt > endsAt) {
    return { endsAt, seenAt: now };
  }

  const back = new Date(endsAt.getTime() + away - AWAY_AFTER_MS);
  return { endsAt: earliest(back, closesAt), seenAt: now };
}

export function isTimeUp({ endsAt }: Pick<TestClock, "endsAt">, now: Date): boolean {
  return endsAt !== null && now.getTime() > endsAt.getTime() + GRACE_MS;
}

function earliest(a: Date | null, b: Date | null): Date | null {
  return a && b ? new Date(Math.min(a.getTime(), b.getTime())) : (a ?? b);
}
