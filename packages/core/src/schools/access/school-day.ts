import { getIsoDay } from "@zoonk/utils/calendar-day";

/** Today by the school's own clock, as a date column holds it. */
export function getSchoolDay({ now, timeZone }: { now: Date; timeZone: string }): Date {
  return new Date(`${getIsoDay({ now, timeZone })}T00:00:00Z`);
}

/** Why an enrollment ended when it's only the year that did, so nobody left. */
export const YEAR_ENDED = "yearEnded";

/** Who's in a class on a day, or was when its year ended. */
export function inClassOn(day: Date) {
  return { OR: [{ endsOn: null }, { endsOn: { gte: day } }, { whyEnded: YEAR_ENDED }] };
}

/**
 * Enrollments open on a day, in the schools given with it. Their last day still counts, a year that's over
 * keeps its students until it's closed, and one that's open has them before its first day. Holidays don't
 * put anyone out of the school.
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
      const day = getSchoolDay({ now, timeZone });

      return {
        OR: [
          { OR: [{ endsOn: null }, { endsOn: { gte: day } }], startsOn: { lte: day } },
          { schoolClass: { year: { state: "open" as const } }, whyEnded: YEAR_ENDED },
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
