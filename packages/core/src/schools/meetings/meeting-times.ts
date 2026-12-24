import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { toInstant } from "../day/school-time";

const MOST_TIMES = 60;

type Evening = {
  day: string;
  /** "18:00" by the school's clock. */
  ends: string;
  minutes: number;
  starts: string;
  timeZone: string;
};

/** An evening cut into meetings of the same length, none past its end. */
export function cutIntoTimes({ day, ends, minutes, starts, timeZone }: Evening) {
  const from = toInstant({ day, time: starts, timeZone }).getTime();
  const until = toInstant({ day, time: ends, timeZone }).getTime();
  const length = minutes * MS_PER_MINUTE;
  const count = Math.min(MOST_TIMES, Math.max(0, Math.floor((until - from) / length)));

  return Array.from({ length: count }, (_, index) => ({
    endsAt: new Date(from + (index + 1) * length),
    startsAt: new Date(from + index * length),
  }));
}

export type OpenTime = { endsAt: Date; id: string; startsAt: Date };

type Pick = { askId: string; time: OpenTime };

function isApart(a: OpenTime, b: OpenTime): boolean {
  return a.endsAt <= b.startsAt || b.endsAt <= a.startsAt;
}

/** From the first of them to the end of the last. */
function getSpan(picks: readonly Pick[]): number {
  const times = picks.map(({ time }) => time);

  return (
    Math.max(...times.map(({ endsAt }) => endsAt.getTime())) -
    Math.min(...times.map(({ startsAt }) => startsAt.getTime()))
  );
}

/**
 * One time for each of a family's meetings, all on one trip: the set that starts and ends closest together,
 * the earliest of those. Three children are three teachers in a row. Null when no set fits without two at once.
 */
export function pickInARow(
  asks: readonly { id: string; times: readonly OpenTime[] }[],
): Map<string, OpenTime> | null {
  const starts = asks
    .flatMap(({ times }) => times)
    .toSorted((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

  const found = starts.flatMap((first) => {
    const picks = fillFrom({ asks, first });
    return picks ? [picks] : [];
  });

  const [best] = found.toSorted((a, b) => getSpan(a) - getSpan(b));
  return best ? new Map(best.map(({ askId, time }) => [askId, time])) : null;
}

/** From one moment on, the next free teacher each time: whoever has the fewest times left goes first. */
function fillFrom({
  asks,
  first,
}: {
  asks: readonly { id: string; times: readonly OpenTime[] }[];
  first: OpenTime;
}): Pick[] | null {
  const waiting = asks.map((ask) => ({
    ...ask,
    times: ask.times.filter(({ startsAt }) => startsAt >= first.startsAt),
  }));

  const picks: Pick[] = [];

  while (picks.length < asks.length) {
    const taken = picks.map(({ time }) => time);

    const next = waiting
      .filter(({ id }) => !picks.some(({ askId }) => askId === id))
      .flatMap(({ id, times }) => {
        const time = times.find((one) => taken.every((other) => isApart(one, other)));
        return time ? [{ askId: id, left: times.length, time }] : [];
      })
      .toSorted(
        (a, b) => a.time.startsAt.getTime() - b.time.startsAt.getTime() || a.left - b.left,
      )[0];

    if (!next) {
      return null;
    }

    picks.push({ askId: next.askId, time: next.time });
  }

  return picks;
}
