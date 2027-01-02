import "server-only";
import { foundRow, tables } from "@zoonk/db";
import { addIsoDays, getWeekday } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { seal } from "../access/seal";
import { listRollSlots } from "../attendance/roll-slots";
import { getMainGrade } from "../day/read-class";
import { toInstant } from "../day/school-time";
import { buildCalendar } from "../places/calendar";
import { type YearRules } from "../places/year-schema";
import {
  type SeededClass,
  type SeededName,
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "./seeded-ids";

const DAYS = 15;
const FIRST_LESSON = "8:10";
const SPREAD = 7;
const TASKS = ["Quiz", "Project"];
/** One in so many is away, late, or owes a mark. Which ones never changes between two seeds. */
const AWAY_EVERY = 19;
const LATE_EVERY = 23;
const OWES_EVERY = 13;
const LOWEST_SHARE = 0.55;
const SHARES = 9;

/** The last class days up to one, or up to the end of a year that's over. */
function listLastDays({
  count,
  rules,
  upTo,
}: {
  count: number;
  rules: YearRules;
  upTo: string;
}): string[] {
  const last = upTo < rules.ends ? upTo : rules.ends;
  const off = new Set(rules.holidays.map(({ date }) => date));

  const madeUp = new Set(
    rules.days.flatMap(({ date, kind }) => (kind === "make-up" ? [date] : [])),
  );

  return Array.from({ length: count * 3 }, (_, index) => addIsoDays({ day: last, days: -index }))
    .filter((day) => day >= rules.starts)
    .filter((day) => madeUp.has(day) || (!off.has(day) && rules.week.includes(getWeekday(day))))
    .slice(0, count);
}

async function writeAttendance({
  ahead = 0,
  db,
  key,
  name,
  rules,
  students,
  timeZone,
  today,
}: Pick<ClassLife, "ahead"> &
  Pick<SeededClass, "name" | "students"> & {
    db: SchoolsDb;
    key: string;
    rules: YearRules;
    timeZone: string;
    today: string;
  }) {
  const classId = seededClassId(key, name);
  const expected = students.map((student) => seededEnrollmentId(key, student));

  const days = listLastDays({
    count: DAYS + ahead,
    rules,
    upTo: addIsoDays({ day: today, days: ahead }),
  });

  const { gradeKeys, subjects } = await db.query.schoolClasses
    .findFirst({ where: { id: classId }, with: { subjects: { orderBy: { id: "asc" } } } })
    .then(foundRow);

  const grade = getMainGrade({ gradeKeys });
  const calendar = buildCalendar({ grade, rules });

  // Once a day or in every lesson, as its place asks.
  const rolls = days.flatMap((day) =>
    listRollSlots({ calendar, date: day, grade, rules, subjects }).map((roll) => ({
      classSubjectId: roll.classSubjectId,
      day,
      id: seededId(key, "roll", name, day, String(roll.slot)),
      slot: roll.slot,
    })),
  );

  const codeFor = (meaning: string) =>
    rules.attendance.codes.find((code) => code.meaning === meaning)?.key;

  if (rolls.length > 0) {
    await db
      .insert(tables.attendanceRolls)
      .values(
        rolls.map(({ classSubjectId, day, id, slot }) => ({
          classId,
          classSubjectId,
          day: new Date(day),
          expected,
          id,
          slot,
          takenAt: toInstant({ day, time: FIRST_LESSON, timeZone }),
        })),
      )
      .onConflictDoNothing();
  }

  const marks = days.flatMap((day, dayIndex) =>
    expected.flatMap((enrollmentId, index) => {
      const turn = dayIndex * expected.length + index + 1;
      const isAway = turn % AWAY_EVERY === 0;
      // Whoever is away today was explained: one nobody explained is a case of its own, with its messages.
      const away = day === today ? ("excused" as const) : ("unexcused" as const);
      const meaning = isAway ? away : ("late" as const);
      const code = codeFor(meaning);

      return code && (isAway || turn % LATE_EVERY === 0)
        ? rolls
            .filter((roll) => roll.day === day)
            .map(({ id: rollId }) => ({ classId, code, enrollmentId, meaning, rollId }))
        : [];
    }),
  );

  if (marks.length > 0) {
    await db.insert(tables.attendanceMarks).values(marks).onConflictDoNothing();
  }
}

async function writeMarks({
  db,
  key,
  name,
  rules,
  students,
  subject,
  today,
}: Pick<SeededClass, "name" | "students"> & {
  db: SchoolsDb;
  key: string;
  rules: YearRules;
  subject: string;
  today: string;
}) {
  const classId = seededClassId(key, name);
  const classSubjectId = seededSubjectId(key, { name, subject });
  const term = rules.terms.findLast(({ starts }) => starts <= today) ?? rules.terms[0];
  const scale = rules.scales.find(({ kind }) => kind === "number");

  if (!term || scale?.kind !== "number") {
    return;
  }

  const columns = TASKS.map((title) => ({
    id: seededId(key, "column", name, subject, title),
    key: title,
    title,
  }));

  if (columns.length > 0) {
    await db
      .insert(tables.markColumns)
      .values(
        columns.map((column) => ({
          ...column,
          classId,
          classSubjectId,
          createdAt: new Date(`${term.starts}T18:00:00Z`),
          termKey: term.key,
        })),
      )
      .onConflictDoNothing();
  }

  const given = columns.flatMap((column, columnIndex) =>
    students.flatMap((student, index) => {
      const turn = columnIndex * students.length + index + 1;
      const share = LOWEST_SHARE + ((turn * SPREAD) % SHARES) / (SHARES * 2);
      const steps = Math.round((scale.min + share * (scale.max - scale.min)) / scale.step);

      // Everyone took the quiz, and two of a class still owe the project.
      return columnIndex > 0 && turn % OWES_EVERY === 0
        ? []
        : [
            {
              classId,
              columnId: column.id,
              enrollmentId: seededEnrollmentId(key, student),
              number: steps * scale.step,
            },
          ];
    }),
  );

  if (given.length > 0) {
    await db.insert(tables.marks).values(given).onConflictDoNothing();
  }
}

export type ClassLife = {
  /** Days to come that have their attendance already, so a copy opened next week still has that day's. */
  ahead?: number;
  /** What everyone with this child must know. */
  alert?: { kind: string; name: SeededName; words: string };
  className: string;
  /** Left out for a class whose marks are written another way. */
  hasMarks?: false;
  subject: string;
};

/** Three weeks of an ordinary class: who came, what they got, and one allergy. */
export async function writeClassLife({
  classes,
  db,
  key,
  life: { ahead, alert, className, hasMarks, subject },
  rules,
  timeZone,
  today,
}: {
  classes: readonly SeededClass[];
  db: SchoolsDb;
  key: string;
  life: ClassLife;
  rules: YearRules;
  timeZone: string;
  today: string;
}): Promise<void> {
  const found = classes.find(({ name }) => name === className);

  if (!found) {
    throw new Error(`There's no class ${className} to fill`);
  }

  const { name, students } = found;
  await writeAttendance({ ahead, db, key, name, rules, students, timeZone, today });

  if (hasMarks !== false) {
    await writeMarks({ db, key, name, rules, students, subject, today });
  }

  if (alert) {
    await db
      .insert(tables.personNotes)
      .values({
        area: "health",
        happenedOn: new Date(rules.starts),
        id: seededId(key, "alert", ...alert.name),
        isAlert: true,
        kind: alert.kind,
        personId: seededPersonId(key, alert.name),
        words: seal(alert.words),
      })
      .onConflictDoNothing();
  }
}
