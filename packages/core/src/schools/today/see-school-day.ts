import { sql } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, openOnDay } from "../access/school-day";
import { EXPECTED, IS_AWAY, WAS_DUE } from "../attendance/days-away";
import { listRollSlots } from "../attendance/roll-slots";
import { getRollStart } from "../attendance/roll-start";
import { byClassName } from "../classes/class-order";
import { nameTeachersToday } from "../classes/name-teachers";
import { getMainGrade, makeCalendars } from "../day/read-class";
import { toInstant } from "../day/school-time";
import { getFullName } from "../day/shown-name";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { liveRole } from "../roles/role-rules";

/** How late a class may be with its attendance before anybody else hears about it. */
const MINUTES_TO_TAKE = 10;

/** An absence somebody at school still has to find out about. */
const UNEXPLAINED = ["alarm", "asked", "toRead"] as const;

const cameSchema = z.object({ here: z.int(), of: z.int() });

const missingSchema = z.object({ id: z.string(), name: z.string() });

const untakenSchema = z.object({
  lateAt: z.iso.datetime(),
  slot: z.int(),
  teacher: z.string().nullable(),
});

const classDaySchema = z.object({
  /** Null while it took no attendance. */
  came: cameSchema.nullable(),
  id: z.string(),
  missing: z.array(missingSchema),
  name: z.string(),
  /** How many of those away nobody has explained yet: whoever runs the school still has to find out about them. */
  unexplained: z.int(),
  /** Every time of the day nobody took, with the moment it's late and whose it is. */
  untaken: z.array(untakenSchema),
});

const schoolDaySchema = z.object({
  asOf: z.iso.datetime(),
  /** Everyone, once, however many classes they had. Null while no class said. */
  came: cameSchema.nullable(),
  /** Every class that meets on that day, or that took attendance, from the first grade on. */
  classes: z.array(classDaySchema),
  /** Today, or the last day anybody took attendance when nobody has class today. Null before there's one. */
  day: z.iso.date().nullable(),
  today: z.iso.date(),
});
export type SchoolDay = z.output<typeof schoolDaySchema>;

type Seen = { classId: string; isAway: boolean; personId: string };

/** Everyone each class expected. Away is only a student every one of its rolls of the day says is away. */
function readCame({ db, day }: { db: SchoolsDb; day: string }): Promise<Seen[]> {
  return db
    .execute<Seen>(sql`
    SELECT roll.class_id AS "classId", enrollment.person_id AS "personId", ${IS_AWAY} AS "isAway"
    FROM ${EXPECTED}
    WHERE roll.day = ${day}::date AND ${WAS_DUE}
    GROUP BY roll.class_id, enrollment.person_id`)
    .then(({ rows }) => rows);
}

const count = (seen: readonly Pick<Seen, "isAway">[]) =>
  seen.length > 0 ? { here: seen.filter(({ isAway }) => !isAway).length, of: seen.length } : null;

/** Somebody in two classes came when either of them says so. */
function countPeople(seen: readonly Seen[]) {
  const people = Map.groupBy(seen, ({ personId }) => personId);

  return count([...people.values()].map((own) => ({ isAway: own.every(({ isAway }) => isAway) })));
}

function readClasses({ date, db, now }: { date: Date; db: SchoolsDb; now: Date }) {
  return db.query.schoolClasses.findMany({
    where: { enrollments: openOnDay(date), year: { state: "open" } },
    with: {
      roles: { where: liveRole(now), with: { person: true } },
      subjects: {
        orderBy: { id: "asc" },
        with: { roles: { where: liveRole(now), with: { person: true } } },
      },
      year: true,
    },
  });
}

/** Classes come from the first grade on, as their school lists them. */
function getGradeOrder({
  gradeKeys,
  year,
}: Awaited<ReturnType<typeof readClasses>>[number]): number {
  const grades = yearRulesSchema.parse(year.rules).stages.flatMap((stage) => stage.grades);
  return grades.findIndex(({ key }) => key === getMainGrade({ gradeKeys }));
}

/** Every time each class takes attendance on a day, with when it's late and whose it is. */
function listTimes({
  classes,
  day,
  timeZone,
}: {
  classes: Awaited<ReturnType<typeof readClasses>>;
  day: string;
  timeZone: string;
}) {
  const calendarOf = makeCalendars();
  const rulesOf = new Map<string, YearRules>();

  return classes.flatMap(({ gradeKeys, id: classId, roles, subjects, year }) => {
    const rules = rulesOf.get(year.id) ?? yearRulesSchema.parse(year.rules);
    rulesOf.set(year.id, rules);
    const grade = getMainGrade({ gradeKeys });
    const calendar = calendarOf({ grade, rules, yearId: year.id });

    return listRollSlots({ calendar, date: day, grade, rules, subjects }).map((slot) => {
      const start = getRollStart({ calendar, day, rules, slot, subjects });
      const subject = subjects.find(({ id }) => id === slot.classSubjectId);

      return {
        classId,
        lateAt: new Date(
          toInstant({ day, time: start, timeZone }).getTime() + MINUTES_TO_TAKE * MS_PER_MINUTE,
        ).toISOString(),
        slot: slot.slot,
        teacher: nameTeachersToday({ ofClass: roles, ofSubject: subject?.roles ?? [] }),
      };
    });
  });
}

/** The day of a whole school, class by class: who came, who didn't, and which ones haven't said. */
export const seeSchoolDay = defineSchoolRead({
  area: "attendance",
  input: z.strictObject({ schoolId: uuidSchema() }),
  isOnPhone: true,
  name: "seeSchoolDay",
  output: schoolDaySchema,
  run: async ({ db, now, school: { timeZone } }) => {
    const date = getSchoolDay({ now, timeZone });
    const today = toIsoDay(date);

    const last = await db.query.attendanceRolls.findFirst({
      columns: { day: true },
      orderBy: { day: "desc" },
      where: { day: { lte: date } },
    });

    const ofToday = await readClasses({ date, db, now });
    const times = listTimes({ classes: ofToday, day: today, timeZone });
    const hasToday = times.length > 0 || (last && toIsoDay(last.day) === today);
    const day = hasToday ? today : last && toIsoDay(last.day);

    if (!day) {
      return { asOf: now.toISOString(), came: null, classes: [], day: null, today };
    }

    const classes = hasToday ? ofToday : await readClasses({ date: parseIsoDay(day), db, now });
    const expected = hasToday ? times : listTimes({ classes, day, timeZone });

    const rolls = await db.query.attendanceRolls.findMany({
      columns: { classId: true, slot: true },
      where: { day: { eq: parseIsoDay(day) } },
    });

    const seen = await readCame({ day, db });

    const people = await db.query.schoolPeople.findMany({
      where: { id: { in: seen.flatMap(({ isAway, personId }) => (isAway ? personId : [])) } },
    });

    const absences = await db.query.absences.findMany({
      columns: { personId: true },
      where: { day: { eq: parseIsoDay(day) }, state: { in: [...UNEXPLAINED] } },
    });

    const unexplained = new Set(absences.map(({ personId }) => personId));
    const nameOf = new Map(people.map((person) => [person.id, getFullName(person)]));
    const taken = new Set(rolls.map(({ classId, slot }) => `${classId}:${slot}`));
    const withRoll = new Set(rolls.map(({ classId }) => classId));

    const orderOf = new Map(classes.map((one) => [one.id, getGradeOrder(one)]));

    return {
      asOf: now.toISOString(),
      came: countPeople(seen),
      classes: classes
        .flatMap(({ id, name }) => {
          const own = seen.filter(({ classId }) => classId === id);

          const untaken = expected.flatMap(({ classId, ...time }) =>
            classId === id && !taken.has(`${id}:${time.slot}`) ? [time] : [],
          );

          return withRoll.has(id) || untaken.length > 0
            ? [
                {
                  came: count(own),
                  id,
                  missing: own
                    .flatMap(({ isAway, personId }) =>
                      isAway ? [{ id: personId, name: nameOf.get(personId) ?? "" }] : [],
                    )
                    .toSorted((a, b) => a.name.localeCompare(b.name)),
                  name,
                  unexplained: own.filter(
                    ({ isAway, personId }) => isAway && unexplained.has(personId),
                  ).length,
                  untaken: untaken.toSorted((a, b) => a.slot - b.slot),
                },
              ]
            : [];
        })
        .toSorted(
          (a, b) =>
            (orderOf.get(a.id) ?? 0) - (orderOf.get(b.id) ?? 0) || byClassName(a.name, b.name),
        ),
      day,
      today,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
