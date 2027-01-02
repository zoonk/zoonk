import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { readAlerts } from "../day/read-alerts";
import { readClassDays } from "../day/read-class";
import { shownNameSchema } from "../day/see-class";
import { getFullName } from "../day/shown-name";
import { readTheirSubjects } from "../day/their-subjects";
import { localizedSchema } from "../places/place-schema";
import { findSchoolPlace } from "../schools/school-place";
import { toMeaning } from "./attendance-codes";
import { inClassOn, listClassmates } from "./expected-students";
import { type RollSlot, getTaken, listRollSlots } from "./roll-slots";
import { readStarts } from "./start-codes";

const meaningSchema = z.enum(["excused", "late", "notExpected", "present", "unexcused"]);

const codeSchema = z.object({
  key: z.string(),
  label: localizedSchema,
  meaning: meaningSchema,
  short: z.string(),
});

const studentSchema = z.object({
  /** What everyone with them must know, such as an allergy. */
  alerts: z.array(z.string()),
  /** The code of what they are when it isn't "here", or of how they start before anybody said. */
  code: z.string().nullable(),
  enrollmentId: z.string(),
  /** The office found them somewhere else, and wrote where. */
  found: z.object({ words: z.string().nullable() }).nullable(),
  name: shownNameSchema,
  number: z.int().nullable(),
  personId: z.string(),
  /** What the family told the school about this day. */
  told: z.object({ comesLater: z.boolean(), words: z.string().nullable() }).nullable(),
});

const slotSchema = z.object({
  classSubjectId: z.string().nullable(),
  isTaken: z.boolean(),
  slot: z.int(),
  starts: z.string().nullable(),
  subjectName: localizedSchema.nullable(),
});

export const rollSchema = z.object({
  canChange: z.boolean(),
  classId: z.string(),
  className: z.string(),
  codes: z.array(codeSchema),
  day: z.iso.date(),
  every: z.enum(["day", "lesson", "session"]),
  /** Its students have numbers, and cards with them that a phone reads. Never where cards aren't offered. */
  hasCards: z.boolean(),
  /** False on a day without classes, and on one that hasn't come. */
  isOpen: z.boolean(),
  languages: z.array(z.string()),
  /** Goes up with each change. 0 before anybody took it. */
  revision: z.int(),
  schoolId: z.string(),
  /** Who is looking, by their id at this school. */
  seenBy: z.string(),
  slot: slotSchema.nullable(),
  slots: z.array(slotSchema),
  students: z.array(studentSchema),
  takenBy: z.string().nullable(),
  today: z.iso.date(),
  yearStarts: z.iso.date(),
});
export type Roll = z.output<typeof rollSchema>;

function pickSlot({
  asked,
  slots,
  takenSlots,
}: {
  asked: number | undefined;
  slots: readonly RollSlot[];
  takenSlots: ReadonlySet<number>;
}): RollSlot | null {
  return (
    slots.find(({ slot }) => slot === asked) ??
    slots.find(({ slot }) => !takenSlots.has(slot)) ??
    slots.at(-1) ??
    null
  );
}

/** One class's attendance for one day, as it stands or ready to be taken. */
export const seeRoll = defineSchoolRead({
  area: "attendance",
  input: z.strictObject({
    classId: uuidSchema(),
    day: z.iso.date().optional(),
    slot: z.int().min(1).optional(),
  }),
  isOnPhone: true,
  name: "seeRoll",
  output: rollSchema,
  run: async ({ actor, db, may, now, school }, { classId, day: asked, slot: askedSlot }) => {
    const today = toIsoDay(getSchoolDay({ now, timeZone: school.timeZone }));
    const day = asked ?? today;
    const date = parseIsoDay(day);

    // None needs another, so they share a trip.
    const [schoolClass, isTheirs, taken] = await Promise.all([
      readClassDays({ classId, db }),
      readTheirSubjects({ area: "attendance", classId, db, now, personId: actor.personId, school }),
      db.query.attendanceRolls.findMany({
        columns: { slot: true },
        where: { classId, day: { eq: date } },
      }),
    ]);

    const { calendar, grade, rules, subjects } = schoolClass;

    const slots = listRollSlots({ calendar, date: day, grade, rules, subjects }).filter(
      ({ classSubjectId }) => classSubjectId === null || isTheirs(classSubjectId),
    );

    const takenSlots = new Set(taken.map(({ slot }) => slot));
    const slot = pickSlot({ asked: askedSlot, slots, takenSlots });

    const roll =
      slot &&
      (await db.query.attendanceRolls.findFirst({
        where: { classId, day: { eq: date }, slot: slot.slot },
        with: { marks: true },
      }));

    const inClass = inClassOn({ classId, day: date });

    // Whoever joined today after it was taken is shown too, since only who was shown is counted.
    const joined =
      roll && day === today
        ? await db.query.enrollments.findMany({ columns: { id: true }, where: inClass })
        : [];

    const students = await listClassmates({
      db,
      school,
      // Whoever was expected when it was taken, or, before that, who's in the class that day.
      where: roll
        ? { classId, id: { in: [...new Set([...roll.expected, ...joined.map(({ id }) => id)])] } }
        : inClass,
    });

    const personIds = students.map(({ personId }) => personId);

    const [alerts, startOf, takenBy] = await Promise.all([
      readAlerts({ db, personIds }),
      readStarts({
        classId,
        day: date,
        db,
        personIds: students.map(({ personId }) => personId),
        rules,
        slot: slot?.slot ?? 1,
        timeZone: school.timeZone,
      }),
      roll?.takenById && db.query.schoolPeople.findFirst({ where: { id: roll.takenById } }),
    ]);

    const marks = new Map(roll?.marks.map(({ code, enrollmentId }) => [enrollmentId, code]));
    const counted = new Set(roll?.expected);
    const nameOf = new Map(rules.subjects.map(({ key, name }) => [key, name]));

    const toSlot = (one: RollSlot) => ({
      ...one,
      isTaken: takenSlots.has(one.slot),
      subjectName: one.subjectKey ? (nameOf.get(one.subjectKey) ?? null) : null,
    });

    return {
      canChange: schoolClass.isOpen && may("change", "attendance"),
      classId,
      className: schoolClass.name,
      codes: rules.attendance.codes.map((code) => ({ ...code, meaning: toMeaning(code) })),
      day,
      every: getTaken({ grade, rules }).every,
      hasCards:
        findSchoolPlace(school).answerCards !== false &&
        students.some(({ number }) => number !== null),
      isOpen: slots.length > 0 && day <= today,
      languages: rules.languages,
      revision: roll?.revision ?? 0,
      schoolId: school.id,
      seenBy: actor.personId,
      slot: slot && toSlot(slot),
      slots: slots.map((one) => toSlot(one)),
      students: students.map((student) => {
        const { code, found, told } = startOf(student.personId);

        return {
          ...student,
          alerts: alerts.get(student.personId) ?? [],
          code: counted.has(student.enrollmentId)
            ? (marks.get(student.enrollmentId) ?? null)
            : code,
          found,
          told,
        };
      }),
      takenBy: takenBy ? getFullName(takenBy) : null,
      today,
      yearStarts: rules.starts,
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
