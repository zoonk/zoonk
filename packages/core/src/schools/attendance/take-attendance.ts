import { type AttendanceMeaning, type AttendanceRoll } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { toDate, toDay } from "../day/day-date";
import { type ClassDays, readClassDays } from "../day/read-class";
import { startSendingMessages } from "../due/start-due-work";
import { toMeaning } from "./attendance-codes";
import { inClassOn } from "./expected-students";
import { type RollMark, mergeMarks } from "./merge-marks";
import { getTaken, listRollSlots } from "./roll-slots";
import { seeRoll } from "./see-roll";
import {
  BEFORE_TELLING_MS,
  askAgain,
  endAbsences,
  stopAsking,
  writeAbsences,
} from "./write-absences";

const MINUTES_IN_A_DAY = 1440;
const MOST_STUDENTS = 200;

const marksSchema = z
  .array(
    z
      .strictObject({ code: z.string().min(1), enrollmentId: uuidSchema() })
      .meta({ id: "RollMark" }),
  )
  .max(MOST_STUDENTS);

const takeAttendanceInput = z.strictObject({
  /** Who tapped it, as the roll they opened said. A phone can change hands before it sends. */
  by: uuidSchema(),
  classId: uuidSchema(),
  /** The lesson's subject, when it's taken by lesson. */
  classSubjectId: uuidSchema().nullable(),
  day: z.iso.date(),
  /** Everyone who isn't here. */
  marks: marksSchema,
  seen: z.strictObject({ marks: marksSchema, revision: z.int().min(0) }),
  slot: z.int().min(1).max(MINUTES_IN_A_DAY),
});
export type TakeAttendance = z.input<typeof takeAttendanceInput>;

type RollPlace = { classId: string; classSubjectId: string | null; day: Date; slot: number };

/**
 * The roll, held until the change is saved. The first to take it writes who was expected, and everyone
 * after them changes that one.
 */
async function openRoll({
  db,
  now,
  personId,
  place,
}: {
  db: SchoolsDb;
  now: Date;
  personId: string;
  place: RollPlace;
}): Promise<{ isNew: boolean; roll: AttendanceRoll }> {
  const { classId, day, slot } = place;
  const key = { classDaySlot: { classId, day, slot } };
  const earlier = await db.attendanceRoll.findUnique({ select: { id: true }, where: key });

  const expected = earlier
    ? []
    : await db.enrollment.findMany({ select: { id: true }, where: inClassOn({ classId, day }) });

  const { count } = earlier
    ? { count: 0 }
    : await db.attendanceRoll.createMany({
        data: {
          ...place,
          expected: expected.map(({ id }) => id),
          takenAt: now,
          takenById: personId,
        },
        skipDuplicates: true,
      });

  await db.$queryRaw`
    SELECT id FROM attendance_rolls
    WHERE class_id = ${classId}::uuid AND day = ${day}::date AND slot = ${slot} FOR UPDATE`;

  return { isNew: count === 1, roll: await db.attendanceRoll.findUniqueOrThrow({ where: key }) };
}

function checkPlace({
  classSubjectId,
  day,
  schoolClass,
  slot,
  today,
}: {
  classSubjectId: string | null;
  day: string;
  schoolClass: ClassDays;
  slot: number;
  today: string;
}): void {
  if (day > today) {
    refuse("notYet");
  }

  const slots = listRollSlots({ ...schoolClass, date: day });
  const isThere = slots.some((one) => one.slot === slot && one.classSubjectId === classSubjectId);

  if (!isThere) {
    refuse("noClasses");
  }
}

async function saveMarks({
  current,
  db,
  marks,
  roll: { classId, id: rollId },
  rules,
}: {
  current: readonly RollMark[];
  db: SchoolsDb;
  marks: readonly RollMark[];
  roll: Pick<AttendanceRoll, "classId" | "id">;
  rules: ClassDays["rules"];
}): Promise<void> {
  const saved = new Map(current.map(({ code, enrollmentId }) => [enrollmentId, code]));
  const changed = marks.filter(({ code, enrollmentId }) => saved.get(enrollmentId) !== code);
  const kept = new Set(marks.map(({ enrollmentId }) => enrollmentId));

  const removed = [...saved.keys()].filter(
    (id) => !kept.has(id) || changed.some(({ enrollmentId }) => enrollmentId === id),
  );

  if (removed.length > 0) {
    await db.attendanceMark.deleteMany({ where: { enrollmentId: { in: removed }, rollId } });
  }

  if (changed.length > 0) {
    await db.attendanceMark.createMany({
      data: changed.map(({ code: key, enrollmentId }) => {
        const code = rules.attendance.codes.find((one) => one.key === key);

        return code
          ? { classId, code: key, enrollmentId, meaning: toMeaning(code), rollId }
          : refuse("unknownCode");
      }),
    });
  }
}

const IN_THE_ROOM = new Set<AttendanceMeaning>(["late", "present"]);

/** Away, and the school knows why. */
const isKnown = (meaning: AttendanceMeaning) =>
  meaning !== "unexcused" && !IN_THE_ROOM.has(meaning);

/**
 * A family is asked about a child nobody explained. It hears that they're at school only once a class has them in
 * the room, and any other code only says that the school knows why they aren't.
 */
async function followAbsences({
  by,
  current,
  day,
  db,
  isToday,
  marks,
  now,
  rules,
  school,
}: {
  by: string;
  current: readonly RollMark[];
  day: Date;
  db: SchoolsDb;
  isToday: boolean;
  marks: readonly RollMark[];
  now: Date;
  rules: ClassDays["rules"];
  school: SchoolFacts;
}): Promise<void> {
  const meanings = new Map(rules.attendance.codes.map((code) => [code.key, toMeaning(code)]));

  const [before, after] = [current, marks].map(
    (list) => new Map(list.map(({ code, enrollmentId }) => [enrollmentId, meanings.get(code)])),
  );

  const changed = [...new Set([...current, ...marks].map(({ enrollmentId }) => enrollmentId))]
    // Nobody writes down who's here, so no mark is one that says so.
    .map((id) => ({ id, is: after?.get(id) ?? "present", was: before?.get(id) ?? "present" }))
    .filter(({ is, was }) => is !== was);

  if (changed.length === 0) {
    return;
  }

  const enrollments = await db.enrollment.findMany({
    select: { id: true, personId: true },
    where: { id: { in: changed.map(({ id }) => id) } },
  });

  const personOf = new Map(enrollments.map(({ id, personId }) => [id, personId]));

  const listPeople = (isOne: (change: (typeof changed)[number]) => boolean) =>
    changed.filter((change) => isOne(change)).flatMap(({ id }) => personOf.get(id) ?? []);

  await askAgain({
    day,
    db,
    now,
    personIds: listPeople(({ is, was }) => is === "unexcused" && isKnown(was)),
  });

  await writeAbsences({
    day,
    db,
    isToday,
    now,
    personIds: listPeople(({ is }) => is === "unexcused"),
  });

  await stopAsking({
    by,
    day,
    db,
    now,
    personIds: listPeople(({ is, was }) => was === "unexcused" && isKnown(is)),
  });

  await endAbsences({
    by,
    day,
    db,
    now,
    personIds: listPeople(({ is, was }) => IN_THE_ROOM.has(is) && !IN_THE_ROOM.has(was)),
    school,
  });
}

function toFields({ day, marks, slot }: { day: string; marks: readonly RollMark[]; slot: number }) {
  const byStudent = marks
    .map(({ code, enrollmentId }) => [enrollmentId, code] as const)
    .toSorted(([a], [b]) => a.localeCompare(b));

  return { day, marks: Object.fromEntries(byStudent), slot };
}

/**
 * Says who isn't here, once for everyone else. The first one keeps who was expected that day, and any later
 * one puts it right. Refused with `changed` when someone else said something different about a student
 * meanwhile, so the screen shows both and asks.
 */
export const takeAttendance = defineSchoolChange({
  alsoChanges: ["messages", "teaching"],
  area: "attendance",
  fromQueue: true,
  input: takeAttendanceInput,
  name: "takeAttendance",
  output: z.object({ here: z.int(), marks: marksSchema, of: z.int(), revision: z.int() }),
  run: async (
    { actor, db, now, school, target },
    { by, classId, classSubjectId: asked, day, marks: mine, seen, slot },
  ) => {
    // The role was checked against the subject's own class, so that's the only one this may change.
    if (target.classId !== classId) {
      refuse("notInClass");
    }

    if (by !== actor.personId) {
      refuse("otherPerson");
    }

    const date = toDate(day);
    const today = toDay(getSchoolDay({ now, timeZone: school.timeZone }));
    const schoolClass = await readClassDays({ classId, db });
    const { grade, rules } = schoolClass;
    const classSubjectId = getTaken({ grade, rules }).every === "lesson" ? asked : null;

    checkPlace({ classSubjectId, day, schoolClass, slot, today });

    const { isNew, roll } = await openRoll({
      db,
      now,
      personId: actor.personId,
      place: { classId, classSubjectId, day: date, slot },
    });

    if (roll.classSubjectId !== classSubjectId) {
      refuse("otherLesson");
    }

    const current = isNew
      ? []
      : await db.attendanceMark.findMany({
          select: { code: true, enrollmentId: true },
          where: { rollId: roll.id },
        });

    const { disagreements, marks } = mergeMarks({
      current,
      expected: roll.expected,
      mine,
      seen: isNew ? { marks: current, revision: roll.revision } : seen,
    });

    if (disagreements.length > 0) {
      refuse("changed");
    }

    const before = toFields({ day, marks: current, slot });
    const after = toFields({ day, marks, slot });

    const isSame = !isNew && JSON.stringify(before) === JSON.stringify(after);
    const revision = isNew || isSame ? roll.revision : roll.revision + 1;

    if (!isSame) {
      await saveMarks({ current, db, marks, roll, rules });
      await db.attendanceRoll.update({ data: { revision }, where: { id: roll.id } });
    }

    if (school.keepsRecords && !isSame) {
      const isToday = day === today;
      await followAbsences({ by, current, day: date, db, isToday, marks, now, rules, school });
    }

    const isAway = new Set(
      rules.attendance.codes
        .filter(({ meaning }) => meaning !== "late" && meaning !== "present")
        .map(({ key }) => key),
    );

    return {
      after,
      before: isNew ? null : before,
      output: {
        here: roll.expected.length - marks.filter(({ code }) => isAway.has(code)).length,
        marks,
        of: roll.expected.length,
        revision,
      },
    };
  },
  // Families of whoever nobody explained hear as soon as the teacher can't have tapped by mistake.
  starts: ({ now, output: { here, of } }) => {
    if (here < of) {
      startSendingMessages(new Date(now.getTime() + BEFORE_TELLING_MS));
    }
  },
  target: ({ classId, classSubjectId }) =>
    classSubjectId ? { classSubject: classSubjectId } : { class: classId },
  whenChanged: {
    ask: ({ classId, day, slot }) => ({ classId, day, slot }),
    reason: "changed",
    see: seeRoll,
  },
});
