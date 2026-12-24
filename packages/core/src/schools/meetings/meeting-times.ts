import { getIsoDay } from "@zoonk/utils/calendar-day";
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

type Ask = { id: string; times: readonly OpenTime[] };

/** Some of the meetings, one after the other, by which of them they are. */
type Trip = { picks: ReadonlyMap<string, OpenTime>; until: number };

const byEnd = (a: OpenTime, b: OpenTime) => a.endsAt.getTime() - b.endsAt.getTime();

/**
 * The trip that starts at this moment and is over soonest. Of two ways to meet the same people, whichever ends first is
 * never worse for the ones left, so only that one is kept: every order is tried without writing them all out.
 */
function findTrip({
  asks,
  longest,
  startsAt,
}: {
  asks: readonly Ask[];
  /** One this long or longer is no better than what was found. */
  longest: number;
  startsAt: number;
}): Trip | null {
  const start: Trip = { picks: new Map(), until: startsAt };

  const all = asks.reduce<Trip[]>(
    (trips) => {
      const next = new Map<string, Trip>();

      for (const { picks, until } of trips) {
        for (const { id, times } of asks.filter((ask) => !picks.has(ask.id))) {
          const time = times.find((one) => one.startsAt.getTime() >= until);
          const ends = time?.endsAt.getTime() ?? Number.POSITIVE_INFINITY;
          const who = asks.filter((ask) => ask.id === id || picks.has(ask.id));
          const key = who.map((ask) => ask.id).join(",");

          if (
            time &&
            ends - startsAt < longest &&
            ends < (next.get(key)?.until ?? Number.POSITIVE_INFINITY)
          ) {
            next.set(key, { picks: new Map([...picks, [id, time]]), until: ends });
          }
        }
      }

      return [...next.values()];
    },
    [start],
  );

  return all[0] ?? null;
}

/** The shortest trip of one day, the earliest of those. */
function findDayTrip(asks: readonly Ask[]): { length: number; trip: Trip } | null {
  const starts = asks.flatMap(({ times }) => times.map(({ startsAt }) => startsAt.getTime()));

  return [...new Set(starts)]
    .toSorted((a, b) => a - b)
    .reduce<ReturnType<typeof findDayTrip>>((best, startsAt) => {
      const longest = best?.length ?? Number.POSITIVE_INFINITY;
      const trip = findTrip({ asks, longest, startsAt });
      return trip ? { length: trip.until - startsAt, trip } : best;
    }, null);
}

/**
 * One time for each of a family's meetings, all on one evening: the set that starts and ends closest together, the
 * earliest of those. Three children are three teachers in a row. Null when no evening fits them all.
 */
export function pickInARow({
  asks,
  timeZone,
}: {
  asks: readonly Ask[];
  /** The school's, which says what one evening is. */
  timeZone: string;
}): ReadonlyMap<string, OpenTime> | null {
  const toDay = ({ startsAt }: OpenTime) => getIsoDay({ now: startsAt, timeZone });
  const days = [...new Set(asks.flatMap(({ times }) => times.map((time) => toDay(time))))];

  const [best] = days
    .toSorted((a, b) => a.localeCompare(b))
    .flatMap((day) => {
      const trip = findDayTrip(
        asks.map(({ id, times }) => ({
          id,
          times: times.filter((time) => toDay(time) === day).toSorted(byEnd),
        })),
      );

      return trip ? [trip] : [];
    })
    .toSorted((a, b) => a.length - b.length);

  return best?.trip.picks ?? null;
}
