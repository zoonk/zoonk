import { type AttendanceRoll, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { MINUTES_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { BEFORE_TELLING_MS, followRoll } from "../absences/follow-roll";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { type ClassDays, readClassDays } from "../day/read-class";
import { startSendingMessages } from "../due/start-due-work";
import { settleAttendance } from "../marks/settle-year";
import { toMeaning } from "./attendance-codes";
import { type RollMark, mergeMarks } from "./merge-marks";
import {
  marksSchema,
  openRoll,
  readExpected,
  readSeen,
  savedSchema,
  seenSchema,
  toTakenAt,
} from "./open-roll";
import { getTaken, listRollSlots } from "./roll-slots";
import { seeRoll } from "./see-roll";

const MOST_SAVES = 50;

const takeAttendanceInput = z.strictObject({
  /** Who tapped it, as the roll they opened said. A phone can change hands before it sends. */
  by: uuidSchema(),
  classId: uuidSchema(),
  /** The lesson's subject, when it's taken by lesson. */
  classSubjectId: uuidSchema().nullable(),
  day: z.iso.date(),
  /** The keys of this phone's own saves of the same roll that nobody answered. */
  earlier: z.array(uuidSchema()).max(MOST_SAVES).default([]),
  /** Everyone who isn't here. */
  marks: marksSchema,
  seen: seenSchema,
  slot: z.int().min(1).max(MINUTES_PER_DAY),
  /** When the teacher said it, which may be long before it gets here. */
  takenAt: z.iso.datetime(),
});
export type TakeAttendance = z.input<typeof takeAttendanceInput>;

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
    await db
      .delete(tables.attendanceMarks)
      .where(matching.attendanceMarks({ enrollmentId: { in: [...removed] }, rollId }));
  }

  if (changed.length > 0) {
    await db.insert(tables.attendanceMarks).values(
      changed.map(({ code: key, enrollmentId }) => {
        const code = rules.attendance.codes.find((one) => one.key === key);

        return code
          ? { classId, code: key, enrollmentId, meaning: toMeaning(code), rollId }
          : refuse("unknownCode");
      }),
    );
  }
}

/** What a later word about a roll changes, up to a year that was closed on it. */
async function saveChange({
  current,
  db,
  marks,
  mayChangeEnds,
  now,
  roll,
  rules,
  said,
  school,
}: Parameters<typeof saveMarks>[0] & {
  mayChangeEnds: boolean;
  now: Date;
  roll: AttendanceRoll;
  /** Whoever disagrees next is told who said this, not who took it first. */
  said: Pick<AttendanceRoll, "expected" | "revision" | "takenById">;
  school: SchoolFacts;
}): Promise<void> {
  await saveMarks({ current, db, marks, roll, rules });

  foundRow(
    await db
      .update(tables.attendanceRolls)
      .set(said)
      .where(eq(tables.attendanceRolls.id, roll.id))
      .returning({ id: tables.attendanceRolls.id }),
  );

  await settleAttendance({
    classId: roll.classId,
    db,
    enrollmentIds: [...new Set([...roll.expected, ...said.expected])],
    mayChangeEnds,
    now,
    school,
  });
}

function countAway({
  marks,
  rules,
}: {
  marks: readonly RollMark[];
  rules: ClassDays["rules"];
}): number {
  const isHere = new Set(
    rules.attendance.codes
      .filter(({ meaning }) => meaning === "late" || meaning === "present")
      .map(({ key }) => key),
  );

  return marks.filter(({ code }) => !isHere.has(code)).length;
}

/** Closing the year counts these days, so one waits for the other. */
async function holdClass(place: { classId: string; db: SchoolsDb }): Promise<ClassDays> {
  await place.db.execute(
    sql`SELECT id FROM school_classes WHERE id = ${place.classId}::uuid FOR NO KEY UPDATE`,
  );

  return readClassDays(place);
}

function toFields({ day, marks, slot }: { day: string; marks: readonly RollMark[]; slot: number }) {
  const byStudent = marks
    .map(({ code, enrollmentId }) => [enrollmentId, code] as const)
    .toSorted(([a], [b]) => a.localeCompare(b));

  return { day, marks: Object.fromEntries(byStudent), slot };
}

/**
 * Says who isn't here, once for everyone else the teacher saw on the screen. Any later one puts it right. Refused with `changed` when someone else said something different about a student
 * meanwhile, so the screen shows both and asks.
 */
export const takeAttendance = defineSchoolChange({
  alsoChanges: ["messages", "teaching"],
  area: "attendance",
  fromQueue: true,
  input: takeAttendanceInput,
  isOnPhone: true,
  name: "takeAttendance",
  output: savedSchema,
  run: async (
    { actor, db, may, now, school, target },
    {
      by,
      classId,
      classSubjectId: asked,
      day,
      earlier,
      marks: mine,
      seen: sent,
      slot,
      takenAt: said,
    },
  ) => {
    // The role was checked against the subject's own class, so that's the only one this may change.
    if (target.classId !== classId) {
      refuse("notInClass");
    }

    if (by !== actor.personId) {
      refuse("otherPerson");
    }

    const date = parseIsoDay(day);
    const today = toIsoDay(getSchoolDay({ now, timeZone: school.timeZone }));
    const schoolClass = await holdClass({ classId, db });
    const { grade, rules } = schoolClass;
    const classSubjectId = getTaken({ grade, rules }).every === "lesson" ? asked : null;

    checkPlace({ classSubjectId, day, schoolClass, slot, today });

    const { isNew, roll } = await openRoll({
      db,
      personId: actor.personId,
      place: { classId, classSubjectId, day: date, slot },
      takenAt: toTakenAt({ day: date, now, school, takenAt: said }),
    });

    if (roll.classSubjectId !== classSubjectId) {
      refuse("otherLesson");
    }

    const isToday = day === today;
    const seen = await readSeen({ db, earlier, personId: actor.personId, seen: sent });

    const { expected, reasons, unseen } = await readExpected({
      db,
      isNew,
      isToday,
      mine,
      roll,
      rules,
      school,
      seen: sent,
    });

    const current = isNew
      ? []
      : await db.query.attendanceMarks.findMany({
          columns: { code: true, enrollmentId: true },
          where: { rollId: roll.id },
        });

    const reasonOf = new Map(reasons.map(({ code, enrollmentId }) => [enrollmentId, code]));

    const { disagreements, marks } = mergeMarks({
      codes: rules.attendance.codes,
      current,
      expected,
      mine: mine.map((mark) => ({ ...mark, code: reasonOf.get(mark.enrollmentId) ?? mark.code })),
      seen: isNew ? { marks: current, revision: roll.revision } : seen,
    });

    if (disagreements.length > 0) {
      refuse("changed");
    }

    const before = toFields({ day, marks: current, slot });
    const after = toFields({ day, marks, slot });

    const isSame =
      expected.length === roll.expected.length && JSON.stringify(before) === JSON.stringify(after);

    const revision = isNew || isSame ? roll.revision : roll.revision + 1;

    if (!isSame) {
      const next = { expected, revision, takenById: actor.personId };

      await saveChange({
        current,
        db,
        marks,
        // Who's here today is always said, whatever was closed early.
        mayChangeEnds: isToday || may("see", "results"),
        now,
        roll,
        rules,
        said: next,
        school,
      });
    }

    const { isRinging } =
      school.keepsRecords && !isSame
        ? await followRoll({ by, day: date, db, enrollmentIds: expected, now, school })
        : { isRinging: false };

    return {
      after,
      before: isNew ? null : before,
      output: {
        here: expected.length - countAway({ marks, rules }),
        isRinging,
        marks,
        of: expected.length,
        revision,
        unseen,
      },
    };
  },
  // Families of whoever nobody explained hear as soon as the teacher can't have tapped by mistake.
  starts: ({ now, output: { here, isRinging, of } }) => {
    if (isRinging) {
      startSendingMessages();
    }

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
