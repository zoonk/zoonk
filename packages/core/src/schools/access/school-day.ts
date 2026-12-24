import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";

/** How long a year that's over and not closed keeps its students: its last marks, and the holidays. */
const DAYS_TO_FINISH = 90;

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);

/** Today by the school's own clock, as a date column holds it. */
export function getSchoolDay({ now, timeZone }: { now: Date; timeZone: string }): Date {
  return toDate(getIsoDay({ now, timeZone }));
}

/** Why an enrollment ended when it's only the year that did, so nobody left. */
export const YEAR_ENDED = "yearEnded";

/** Who's in a class on a day, or was when its year ended. */
export function inClassOn(day: Date) {
  return { OR: [{ endsOn: null }, { endsOn: { gte: day } }, { whyEnded: YEAR_ENDED }] };
}

/** The last day of the oldest year there's still time to finish. */
export function getOldestToFinish(day: string): Date {
  return toDate(addIsoDays({ day, days: -DAYS_TO_FINISH }));
}

/**
 * Enrollments open on a day, in the schools given with it. Their last day still counts. Holidays put nobody
 * out: a year that's over keeps its students until it's closed or there was time to finish it, and one
 * that's open has them before its first day.
 */
export function openOn({
  now,
  schools,
}: {
  now: Date;
  schools: readonly { id: string; timeZone: string }[];
}) {
  return {
    OR: schools.map(({ id, timeZone }) => {
      const today = getIsoDay({ now, timeZone });
      const day = toDate(today);
      const lastToFinish = getOldestToFinish(today);

      return {
        OR: [
          { OR: [{ endsOn: null }, { endsOn: { gte: day } }], startsOn: { lte: day } },
          {
            // Whoever left the year after it is out of this one too, though its marks aren't finished.
            person: {
              enrollments: {
                none: {
                  endsOn: { lt: day },
                  schoolClass: { year: { startsOn: { gte: lastToFinish } } },
                  whyEnded: "left",
                },
              },
            },
            schoolClass: { year: { endsOn: { gte: lastToFinish }, state: "open" as const } },
            whyEnded: YEAR_ENDED,
          },
          {
            endsOn: null,
            schoolClass: { year: { startsOn: { gt: day }, state: "open" as const } },
          },
        ],
        schoolId: id,
      };
    }),
  };
}

/**
 * Enrollments whose keys still open: open on a day, in a year nobody closed. On the day a year is closed its
 * students are still in it, and what let them in isn't any use.
 */
export function letsInOn(given: Parameters<typeof openOn>[0]) {
  return { AND: openOn(given), schoolClass: { year: { state: { not: "closed" as const } } } };
}
