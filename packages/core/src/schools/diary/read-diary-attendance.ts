import "server-only";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { isOpenOnDay } from "../access/school-day";
import { listRollSlots } from "../attendance/roll-slots";
import { type ClassDays } from "../day/read-class";
import { NOT_IN_CLASS, countAttendance } from "../places/attendance";
import { type DiaryDocument } from "./diary-schema";

const MONTH = "YYYY-MM".length;

export type DiaryStudent = {
  enrollmentId: string;
  name: string;
  number: number | null;
  /** Their whole name, with their number in the class when somebody else has the very same one. */
  toldApart: string;
  /** Every stay in this class, since somebody who left and came back has two. */
  stays: { endsOn: Date | null; id: string; startsOn: Date }[];
};

export type DiaryRange = { from: string; until: string };

/** Each time attendance was taken from a day to another, with the codes of who wasn't simply there. */
export async function readRolls({
  classId,
  classSubjectIds,
  db,
  range: { from, until },
}: {
  classId: string;
  classSubjectIds: readonly string[];
  db: SchoolsDb;
  range: DiaryRange;
}) {
  const rolls = await db.attendanceRoll.findMany({
    select: {
      classSubjectId: true,
      day: true,
      expected: true,
      marks: { select: { code: true, enrollmentId: true } },
      slot: true,
      takenById: true,
    },
    where: {
      OR: [{ classSubjectId: null }, { classSubjectId: { in: [...classSubjectIds] } }],
      classId,
      day: { gte: parseIsoDay(from), lte: parseIsoDay(until) },
    },
  });

  return rolls.map(({ day, marks, ...roll }) => ({
    ...roll,
    codeOf: new Map(marks.map(({ code, enrollmentId }) => [enrollmentId, code])),
    day: toIsoDay(day),
  }));
}

type DiaryRoll = Awaited<ReturnType<typeof readRolls>>[number];

function wasInClass({ stays }: DiaryStudent, day: string): boolean {
  const date = parseIsoDay(day);

  return stays.some((stay) => isOpenOnDay(stay, date));
}

/** The stay an attendance was taken for. Null when it never asked about this student. */
function findStay({ stays }: DiaryStudent, { expected }: DiaryRoll) {
  return stays.find(({ id }) => expected.includes(id)) ?? null;
}

type Time = { day: string; roll: DiaryRoll | null; slot: number };

/** Every time attendance was due and every time it was taken, which a changed timetable can set apart. */
function listTimes({
  classDays: { calendar, grade, rules, subjects },
  classSubjectIds,
  due,
  range: { from, until },
  rolls,
}: {
  classDays: ClassDays;
  classSubjectIds: readonly string[];
  due: DiaryRange;
  range: DiaryRange;
  rolls: readonly DiaryRoll[];
}): Time[] {
  const isOurs = ({ classSubjectId }: { classSubjectId: string | null }) =>
    classSubjectId === null || classSubjectIds.includes(classSubjectId);

  const taken = rolls
    .filter((roll) => isOurs(roll) && from <= roll.day && roll.day <= until)
    .map((roll): Time => ({ day: roll.day, roll, slot: roll.slot }));

  const takenAt = new Set(taken.map(({ day, slot }) => `${day}:${slot}`));

  const missing = calendar
    .filter(({ date }) => from <= date && date <= until && due.from <= date && date <= due.until)
    .flatMap(({ date }) =>
      listRollSlots({ calendar, date, grade, rules, subjects })
        .filter((slot) => isOurs(slot) && !takenAt.has(`${date}:${slot.slot}`))
        .map(({ slot }): Time => ({ day: date, roll: null, slot })),
    );

  return [...taken, ...missing].toSorted((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot);
}

function readCell({
  here,
  nth,
  rules,
  student,
  time: { day, roll },
}: {
  here: readonly string[];
  nth: number;
  rules: ClassDays["rules"];
  student: DiaryStudent;
  time: Time;
}): { code: string | null; text: string } {
  const stay = roll && findStay(student, roll);

  // One in the class whom nobody asked about is left to fill in, and never said to be out of it.
  if (!stay) {
    return { code: null, text: wasInClass(student, day) ? "" : NOT_IN_CLASS };
  }

  const code = roll.codeOf.get(stay.id) ?? null;
  const known = rules.attendance.codes.find(({ key }) => key === code);
  return { code, text: known?.short ?? here[nth - 1] ?? here.at(-1) ?? "" };
}

/** A term's attendance, a month at a time: who was there, by the place's own codes. */
export function toMonths({
  here,
  students,
  ...asked
}: Parameters<typeof listTimes>[0] & {
  here: readonly string[];
  students: readonly DiaryStudent[];
}): DiaryDocument["months"] {
  const { rules } = asked.classDays;
  const times = listTimes(asked);
  const ofDay = Map.groupBy(times, ({ day }) => day);

  const placed = times.map((time) => {
    const all = ofDay.get(time.day) ?? [];
    return { isAlone: all.length === 1, nth: all.indexOf(time) + 1, time };
  });

  // With no roll at all, a page of empty squares would say less than nothing.
  if (times.every(({ roll }) => roll === null)) {
    return [];
  }

  return [...Map.groupBy(placed, ({ time }) => time.day.slice(0, MONTH))].map(([month, own]) => ({
    month,
    rows: students.map((student) => {
      const { enrollmentId, name, number } = student;
      const cells = own.map(({ nth, time }) => readCell({ here, nth, rules, student, time }));

      const { excused, unexcused } = countAttendance({
        codes: cells.flatMap(({ code }) => code ?? []),
        rules,
        taken: own.length,
      });

      return {
        cells: cells.map(({ text }) => text),
        enrollmentId,
        missed: excused + unexcused,
        name,
        number,
      };
    }),
    times: own.map(({ isAlone, nth, time: { day, roll } }) => ({
      day,
      isWhole:
        roll !== null &&
        students.every((student) => !wasInClass(student, day) || findStay(student, roll)),
      nth: isAlone ? null : nth,
    })),
  }));
}
