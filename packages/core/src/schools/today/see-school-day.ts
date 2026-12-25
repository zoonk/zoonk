import { sql } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, openOnDay } from "../access/school-day";
import { type RollSlot, listRollSlots } from "../attendance/roll-slots";
import { nameTeachersToday } from "../classes/name-teachers";
import { listMeetings } from "../day/class-meets";
import { getMainGrade, makeCalendars } from "../day/read-class";
import { toInstant } from "../day/school-time";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { liveRole } from "../roles/role-rules";

/** How late a class may be with its attendance before anybody else hears about it. */
const MINUTES_TO_TAKE = 10;
/** When a class with no timetable is taken to have begun, for the first time of the day and the second. */
const USUAL_STARTS = ["09:00", "13:00"] as const;
const NOON = "12:00";
const DAYS_SHOWN = 10;

const schoolDaySchema = z.object({
  asOf: z.iso.datetime(),
  /** Classes that took attendance today. */
  counted: z.int(),
  /** The last days anybody took attendance, today last. Each student once, however many lessons they had. */
  days: z.array(z.object({ day: z.iso.date(), here: z.int(), of: z.int() })),
  today: z.iso.date(),
  /** Every time of today nobody took, with the moment it's late. */
  untaken: z.array(
    z.object({
      classId: z.string(),
      className: z.string(),
      lateAt: z.iso.datetime(),
      slot: z.int(),
      teacher: z.string().nullable(),
    }),
  ),
});
export type SchoolDay = z.output<typeof schoolDaySchema>;

/** Here is anyone who came to any of it: only a student every roll of the day says is away counts as away. */
function countDays({ db, today }: { db: SchoolsDb; today: Date }): Promise<SchoolDayRow[]> {
  return db
    .execute<SchoolDayRow>(sql`
    WITH shown AS (
      SELECT DISTINCT day FROM attendance_rolls WHERE day <= ${today}::date ORDER BY day DESC LIMIT ${DAYS_SHOWN}
    ), students AS (
      SELECT roll.day, enrollment.person_id,
        bool_and(mark.meaning IS NOT NULL AND mark.meaning IN ('excused', 'unexcused')) AS is_away
      FROM attendance_rolls roll
        CROSS JOIN LATERAL unnest(roll.expected) AS due(id)
        JOIN enrollments enrollment ON enrollment.id = due.id
        LEFT JOIN attendance_marks mark ON mark.roll_id = roll.id AND mark.enrollment_id = due.id
      WHERE roll.day IN (SELECT day FROM shown) AND mark.meaning IS DISTINCT FROM 'notExpected'
      GROUP BY roll.day, enrollment.person_id
    )
    SELECT day, count(*) FILTER (WHERE NOT is_away)::int AS here, count(*)::int AS "of"
    FROM students GROUP BY day ORDER BY day`)
    .then(({ rows }) => rows);
}

type SchoolDayRow = { day: Date; here: number; of: number };

/** When the class begins the part of the day a roll is for, by the school's clock. */
function getStart({
  calendar,
  day,
  rules,
  slot: { slot, starts },
  subjects,
}: {
  calendar: Parameters<typeof listMeetings>[0]["calendar"];
  day: string;
  rules: YearRules;
  slot: RollSlot;
  subjects: readonly { meets: unknown }[];
}): string {
  if (starts !== null) {
    return starts;
  }

  const isSecond = slot > 1;

  const [first] = subjects
    .flatMap(({ meets }) => listMeetings({ calendar, date: day, meets, rules }))
    .flatMap((meeting) => meeting.starts ?? [])
    .filter((time) => !isSecond || time >= NOON)
    .toSorted();

  return first ?? USUAL_STARTS[isSecond ? 1 : 0];
}

/** The day of a whole school: who came, and which classes haven't said. */
export const seeSchoolDay = defineSchoolRead({
  area: "attendance",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeSchoolDay",
  output: schoolDaySchema,
  run: async ({ db, now, school: { timeZone } }) => {
    const date = getSchoolDay({ now, timeZone });
    const today = toIsoDay(date);

    const classes = await db.query.schoolClasses.findMany({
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

    const rolls = await db.query.attendanceRolls.findMany({
      columns: { classId: true, slot: true },
      where: { day: { eq: date } },
    });

    const taken = new Set(rolls.map(({ classId, slot }) => `${classId}:${slot}`));
    const calendarOf = makeCalendars();
    const rulesOf = new Map<string, YearRules>();

    const untaken = classes.flatMap(({ gradeKeys, id: classId, name, roles, subjects, year }) => {
      const rules = rulesOf.get(year.id) ?? yearRulesSchema.parse(year.rules);
      rulesOf.set(year.id, rules);
      const grade = getMainGrade({ gradeKeys });
      const calendar = calendarOf({ grade, rules, yearId: year.id });

      return listRollSlots({ calendar, date: today, grade, rules, subjects })
        .filter(({ slot }) => !taken.has(`${classId}:${slot}`))
        .map((slot) => {
          const start = getStart({ calendar, day: today, rules, slot, subjects });
          const subject = subjects.find(({ id }) => id === slot.classSubjectId);

          return {
            classId,
            className: name,
            lateAt: new Date(
              toInstant({ day: today, time: start, timeZone }).getTime() +
                MINUTES_TO_TAKE * MS_PER_MINUTE,
            ).toISOString(),
            slot: slot.slot,
            teacher: nameTeachersToday({ ofClass: roles, ofSubject: subject?.roles ?? [] }),
          };
        });
    });

    const days = await countDays({ db, today: date });

    return {
      asOf: now.toISOString(),
      counted: new Set(rolls.map(({ classId }) => classId)).size,
      days: days.map(({ day, here, of }) => ({ day: toIsoDay(day), here, of })),
      today,
      untaken: untaken.toSorted(
        (a, b) =>
          a.className.localeCompare(b.className, undefined, { numeric: true }) || a.slot - b.slot,
      ),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
