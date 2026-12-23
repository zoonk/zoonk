import { getIsoDay } from "@zoonk/utils/calendar-day";

/** Today by the school's own clock, as a date column holds it. */
export function getSchoolDay({ now, timeZone }: { now: Date; timeZone: string }): Date {
  return new Date(`${getIsoDay({ now, timeZone })}T00:00:00Z`);
}

/** Enrollments open on a day, in the schools given with it. Their last day still counts. */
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
        OR: [{ endsOn: null }, { endsOn: { gte: day } }],
        schoolId: id,
        startsOn: { lte: day },
      };
    }),
  };
}
