import { type Enrollment, type Filter } from "@zoonk/db";
import { addIsoDays, getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";

/** How long a year that's over and not closed keeps its students: its last marks, and the holidays. */
const DAYS_TO_FINISH = 90;

/** Today by the school's own clock, as a date column holds it. */
export function getSchoolDay({ now, timeZone }: { now: Date; timeZone: string }): Date {
  return parseIsoDay(getIsoDay({ now, timeZone }));
}

/** Why an enrollment ended when it's only the year that did, so nobody left. */
export const YEAR_ENDED = "yearEnded";

/**
 * Places somebody has on a day, the first and last ones included. The place with no last day is where they'll
 * be, and not where they are, from the moment a move is planned.
 */
export function openOnDay(day: Date) {
  return {
    OR: [{ endsOn: { isNull: true } }, { endsOn: { gte: day } }],
    startsOn: { lte: day },
  } satisfies Filter<"enrollments">;
}

/** The same, of a place already read. */
export function isOpenOnDay(
  { endsOn, startsOn }: Pick<Enrollment, "endsOn" | "startsOn">,
  day: Date,
): boolean {
  return startsOn <= day && (endsOn === null || endsOn >= day);
}

/** Whoever hasn't left by a day: who's there, who is still to come, and who was there when the year ended. */
export function notLeftOn(day: Date) {
  return {
    OR: [{ endsOn: { isNull: true } }, { endsOn: { gte: day } }, { whyEnded: YEAR_ENDED }],
  } satisfies Filter<"enrollments">;
}

/** The last day of the oldest year there's still time to finish. */
export function getOldestToFinish(day: string): Date {
  return parseIsoDay(addIsoDays({ day, days: -DAYS_TO_FINISH }));
}

/** When there's nothing left to finish of a year, wherever its school is: a day's end comes a day later in the west. */
export function getEndOfFinishing(yearEnds: Date): Date {
  return new Date(yearEnds.getTime() + (DAYS_TO_FINISH + 2) * MS_PER_DAY);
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
}): Filter<"enrollments"> {
  // Nobody is in none of them.
  if (schools.length === 0) {
    return { id: { in: [] } };
  }

  return {
    OR: schools.map(({ id, timeZone }) => {
      const today = getIsoDay({ now, timeZone });
      const day = parseIsoDay(today);
      const lastToFinish = getOldestToFinish(today);

      return {
        OR: [
          openOnDay(day),
          {
            // Whoever left the year after it is out of this one too, though its marks aren't finished.
            person: {
              NOT: {
                enrollments: {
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
            endsOn: { isNull: true },
            schoolClass: { year: { startsOn: { gt: day }, state: "open" as const } },
          },
        ],
        schoolId: id,
      };
    }),
  };
}

type Stay = Pick<Enrollment, "endsOn" | "startsOn">;

const toEndTime = ({ endsOn }: Stay) => endsOn?.getTime() ?? Number.MAX_SAFE_INTEGER;

/**
 * Somebody's places in order, the one that ends last at the end. Whoever left and came back has one after the other, and a
 * record joined to theirs can leave two at once, where the one that goes on is theirs.
 */
export function compareStays(a: Stay, b: Stay): number {
  return toEndTime(a) - toEndTime(b) || a.startsOn.getTime() - b.startsOn.getTime();
}

/**
 * Of the places `openOn` finds of one person, the one they're in: next year's is open from when an office opens it,
 * weeks before this one ends. On holidays it's still last year's, whose marks and days are what there is to see.
 */
export function pickPlaceNow<One extends Stay>(places: readonly One[], day: Date): One | null {
  const inOrder = places.toSorted((a, b) => a.startsOn.getTime() - b.startsOn.getTime());
  return inOrder.findLast(({ startsOn }) => startsOn <= day) ?? inOrder[0] ?? null;
}

/** The same for many people at once: each has one place. */
export function pickPlacesNow<One extends Stay & Pick<Enrollment, "personId">>(
  places: readonly One[],
  day: Date,
): One[] {
  return [...Map.groupBy(places, ({ personId }) => personId).values()].flatMap(
    (own) => pickPlaceNow(own, day) ?? [],
  );
}

/** Every class one person has this year, a group beside their own too. */
export function keepYearNow<
  One extends Stay & Pick<Enrollment, "kind"> & { schoolClass: { yearId: string } },
>(places: readonly One[], day: Date): One[] {
  const main = places.filter(({ kind }) => kind === "main");
  const now = pickPlaceNow(main.length > 0 ? main : places, day);
  return places.filter(({ schoolClass }) => schoolClass.yearId === now?.schoolClass.yearId);
}
