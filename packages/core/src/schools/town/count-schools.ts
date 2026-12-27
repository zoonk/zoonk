import "server-only";
import { eq, sql, tables } from "@zoonk/db";
import { getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { type SchoolReach } from "../access/reach";
import { getSchoolDay, openOnDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { EXPECTED, IS_AWAY, WAS_DUE } from "../attendance/days-away";
import { inAnyClassNow } from "../attendance/expected-students";
import { listRollSlots } from "../attendance/roll-slots";
import { getRollStart } from "../attendance/roll-start";
import { getMainGrade, makeCalendars } from "../day/read-class";
import { toInstant } from "../day/school-time";
import { yearRulesSchema } from "../places/year-schema";
import { pickCurrentYear } from "../years/current-year";

/** A school puts its own classes right first. Its town hears when an hour went by and nobody took any. */
const MINUTES_BEFORE_TOWN = 60;

type Counting = { now: Date; reach: SchoolReach; schools: readonly SchoolFacts[] };

/** What's counted together: each school, or each class. */
type By = "classId" | "schoolId";

const { enrollments, schoolClasses, schoolYears } = tables;

/** The year each school is in now, whose classes are the ones counted. */
async function listYearsNow({ now, reach, schools }: Counting) {
  const years = await reach.schoolClasses
    .select(
      {
        endsOn: schoolYears.endsOn,
        id: schoolYears.id,
        schoolId: schoolYears.schoolId,
        startsOn: schoolYears.startsOn,
        state: schoolYears.state,
      },
      { schoolId: { in: schools.map(({ id }) => id) } },
    )
    .innerJoin(schoolYears, eq(schoolYears.id, schoolClasses.yearId))
    .groupBy(schoolYears.id);

  const bySchool = Map.groupBy(years, ({ schoolId }) => schoolId);

  return schools.flatMap(({ id, timeZone }) => {
    const day = getSchoolDay({ now, timeZone });
    const year = pickCurrentYear({ day, years: bySchool.get(id) ?? [] });
    return year ? [{ ...year, timeZone }] : [];
  });
}

/** How many different students each has now, by its id. */
export async function countStudents({
  by,
  ...counting
}: Counting & { by: By }): Promise<Map<string, number>> {
  const { now, reach } = counting;
  const years = await listYearsNow(counting);

  // The schools of a town share a calendar, so they're counted together.
  const alike = Map.groupBy(years, ({ endsOn, startsOn, state, timeZone }) =>
    [startsOn.getTime(), endsOn.getTime(), state, timeZone].join(" "),
  );

  const counted = await Promise.all(
    [...alike.values()].map(async ([year, ...others]) =>
      year
        ? reach.enrollments
            .select(
              {
                id: enrollments[by],
                students: sql<number>`count(DISTINCT ${enrollments.personId})::int`,
              },
              {
                AND: [inAnyClassNow({ now, timeZone: year.timeZone, year })],
                schoolClass: { yearId: { in: [year, ...others].map(({ id }) => id) } },
              },
            )
            .groupBy(enrollments[by])
        : [],
    ),
  );

  return new Map(counted.flat().map(({ id, students }) => [id, students]));
}

export type Came = {
  /** Classes that took attendance. */
  classes: number;
  here: number;
  of: number;
};

/** The column of the roll that's outside, which has the same names as the ones inside. */
const COUNTED_AT = {
  classId: sql`roll.class_id = attendance_rolls.class_id`,
  schoolId: sql`roll.school_id = attendance_rolls.school_id`,
} as const;

/** Who came today, only in the classes that said: each student once, however many lessons they had. */
export async function countHere({
  by,
  now,
  reach,
  schools,
}: Counting & { by: By }): Promise<Map<string, Came>> {
  const rolls = tables.attendanceRolls;
  const byDay = Map.groupBy(schools, ({ timeZone }) => getIsoDay({ now, timeZone }));

  const counted = await Promise.all(
    [...byDay].map(([day, there]) =>
      reach.attendanceRolls
        .select(
          {
            classes: sql<number>`count(DISTINCT attendance_rolls.class_id)::int`,
            id: rolls[by],
            students: sql<Pick<Came, "here" | "of">>`(
              SELECT jsonb_build_object('here', count(*) FILTER (WHERE NOT is_away), 'of', count(*))
              FROM (
                SELECT ${IS_AWAY} AS is_away FROM ${EXPECTED}
                WHERE ${COUNTED_AT[by]} AND roll.day = ${day}::date AND ${WAS_DUE}
                GROUP BY enrollment.person_id
              ) AS student
            )`,
          },
          { day: { eq: parseIsoDay(day) }, schoolId: { in: there.map(({ id }) => id) } },
        )
        .groupBy(rolls[by]),
    ),
  );

  return new Map(
    counted.flat().map(({ classes, id, students }) => [id, { classes, ...students }] as const),
  );
}

/** When each of these is late with a day's attendance none of its classes took. None on a day without classes. */
export async function findLateStarts({
  now,
  reach,
  schools,
}: Counting): Promise<Map<string, string>> {
  const byDay = Map.groupBy(schools, ({ timeZone }) => getIsoDay({ now, timeZone }));

  const found = await Promise.all(
    [...byDay].map(([day, there]) =>
      findLateOn({ date: parseIsoDay(day), day, reach, schools: there }),
    ),
  );

  return new Map(found.flat());
}

async function findLateOn({
  date,
  day,
  reach,
  schools,
}: Pick<Counting, "reach" | "schools"> & { date: Date; day: string }) {
  const inSchools = { schoolId: { in: schools.map(({ id }) => id) } };

  const [classes, years] = await Promise.all([
    reach.schoolClasses.findMany({
      columns: { gradeKeys: true, id: true, schoolId: true, yearId: true },
      where: { ...inSchools, enrollments: openOnDay(date), year: { state: "open" } },
      with: { subjects: { columns: { id: true, meets: true, subjectKey: true } } },
    }),
    reach.schoolClasses
      .select({ id: schoolYears.id, rules: schoolYears.rules }, inSchools)
      .innerJoin(schoolYears, eq(schoolYears.id, schoolClasses.yearId))
      .groupBy(schoolYears.id),
  ]);

  const taught = new Set(classes.map(({ yearId }) => yearId));

  const rulesOf = new Map(
    years.flatMap(({ id, rules }) =>
      taught.has(id) ? [[id, yearRulesSchema.parse(rules)] as const] : [],
    ),
  );

  const calendarOf = makeCalendars();

  return schools.flatMap(({ id, timeZone }): [string, string][] => {
    const starts = classes
      .filter(({ schoolId }) => schoolId === id)
      .flatMap(({ gradeKeys, subjects, yearId }) => {
        const rules = rulesOf.get(yearId);
        const grade = getMainGrade({ gradeKeys });

        if (!rules) {
          return [];
        }

        const calendar = calendarOf({ grade, rules, yearId });

        return listRollSlots({ calendar, date: day, grade, rules, subjects }).map((slot) =>
          getRollStart({ calendar, day, rules, slot, subjects }),
        );
      })
      .toSorted();

    const [first] = starts;

    return first
      ? [
          [
            id,
            new Date(
              toInstant({ day, time: first, timeZone }).getTime() +
                MINUTES_BEFORE_TOWN * MS_PER_MINUTE,
            ).toISOString(),
          ],
        ]
      : [];
  });
}
