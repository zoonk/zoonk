import "server-only";
import { eq, sql, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { listClassmates } from "../attendance/expected-students";
import { subjectGradesSchema, toCourseSubject } from "../classes/class-shape";
import { readClassDays } from "../day/read-class";
import { shownNameSchema } from "../day/see-class";
import { getWeekStart } from "../goal/goal-rules";
import { listPersonIds, readOwners } from "../people/person-ids";
import { type SelfInClass, findSelfInClass } from "../work/student-in-class";
import {
  addRule,
  afterWeek,
  askedMinutes,
  beginsOn,
  classDates,
  findClassRule,
  listOwnAmounts,
  practiceDays,
  weeklyRule,
} from "./week";

async function readWeek({
  classId,
  classSubjectId,
  db,
  now,
  timeZone,
}: {
  classId: string | null;
  classSubjectId: string;
  db: SchoolsDb;
  now: Date;
  timeZone: string;
}) {
  if (!classId) {
    return refuse("notFound");
  }

  const { calendar, isOpen, rules, subjects } = await readClassDays({ classId, db });
  const subject = subjects.find((one) => one.id === classSubjectId);
  const grade = subject && subjectGradesSchema.parse(subject.grades).find((one) => one.language);

  if (
    !subject ||
    !grade?.course ||
    !grade.language ||
    subject.subjectKey !== toCourseSubject(grade.course)
  ) {
    return refuse("notFound");
  }

  const today = getIsoDay({ now, timeZone });

  return {
    calendar,
    classId,
    courseId: grade.course,
    from: getWeekStart({ day: today, week: rules.week }),
    isOpen,
    language: grade.language,
    subjectKey: subject.subjectKey,
    today,
    week: rules.week,
    weekly: weeklyRule.array().parse(subject.weekly),
  };
}

export const setWeeklyMinutes = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "teaching",
  input: weeklyRule.omit({ from: true }).extend({ classSubjectId: uuidSchema() }).strict(),
  isOnPhone: true,
  name: "setWeeklyMinutes",
  needsLessons: true,
  output: z.object({ from: z.iso.date() }),
  run: async ({ db, now, school, target }, { classSubjectId, enrollmentIds, minutes }) => {
    await db.execute(
      sql`SELECT id FROM class_subjects WHERE id = ${classSubjectId}::uuid FOR UPDATE`,
    );

    const { calendar, classId, from, isOpen, today, weekly } = await readWeek({
      classId: target.classId,
      classSubjectId,
      db,
      now,
      timeZone: school.timeZone,
    });

    if (!isOpen) {
      return refuse("yearClosed");
    }

    if (enrollmentIds.length > 0) {
      const students = await db.query.enrollments.findMany({
        columns: { id: true },
        where: { classId, id: { in: enrollmentIds } },
      });

      if (students.length !== enrollmentIds.length) {
        return refuse("notFound");
      }
    }

    const start = beginsOn({ calendar, from, rules: weekly, today });

    const rules = addRule(weekly, { enrollmentIds, from: start, minutes });

    await db
      .update(tables.classSubjects)
      .set({ weekly: rules })
      .where(eq(tables.classSubjects.id, classSubjectId));

    return {
      after: { from: start, minutes },
      before: { minutes: weekly.at(-1)?.minutes ?? 0 },
      output: { from: start },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

const weekStudent = z.object({
  days: z.array(z.object({ date: z.iso.date(), seconds: z.int() })),
  enrollmentId: uuidSchema(),
  minutes: z.int(),
  name: shownNameSchema,
  personId: uuidSchema(),
  target: z.int(),
});

const languageWeek = z.object({
  from: z.iso.date(),
  minutes: z.int(),
  students: z.array(weekStudent),
});

export const seeLanguageWeeks = defineSchoolRead({
  area: "learning",
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  isOnPhone: true,
  name: "seeLanguageWeeks",
  needsLessons: true,
  output: z.object({
    canExport: z.boolean(),
    canTeach: z.boolean(),
    classId: uuidSchema(),
    courseId: uuidSchema(),
    language: z.string(),
    /** Who has an amount of their own, which goes over the class's. */
    own: z.array(weeklyRule.pick({ enrollmentIds: true, minutes: true })),
    /** The class's own amount. */
    rule: weeklyRule.nullable(),
    starts: z.iso.date(),
    weeks: z.array(languageWeek),
  }),
  run: async ({ db, now, school, target, may }, { classSubjectId }) => {
    const { timeZone } = school;

    const { calendar, classId, courseId, from, language, subjectKey, today, week, weekly } =
      await readWeek({ classId: target.classId, classSubjectId, db, now, timeZone });

    const first = calendar.at(0)?.date ?? from;

    const starts = new Set([
      from,
      ...calendar
        .filter((day) => day.date <= today && day.date >= first)
        .map((day) => getWeekStart({ day: day.date, week })),
    ]);

    const ordered = [...starts].toSorted().toReversed();
    const earliest = ordered.at(-1) ?? from;

    const enrollments = await db.query.enrollments.findMany({
      columns: { endsOn: true, id: true, personId: true, startsOn: true },
      where: {
        OR: [{ endsOn: { isNull: true } }, { endsOn: { gte: parseIsoDay(earliest) } }],
        classId,
        startsOn: { lte: parseIsoDay(today) },
      },
    });

    const ids = enrollments.map((one) => one.personId);
    const { ids: recordIds, toOwner } = await readOwners(db, ids);

    const [roster, works, previous] = await Promise.all([
      listClassmates({
        db,
        school,
        where: { classId, id: { in: enrollments.map((one) => one.id) } },
      }),
      db.query.works.findMany({
        columns: { finishedAt: true, personId: true, seconds: true },
        where: {
          assignment: { classSubject: { subjectKey }, kind: "lesson" },
          finishedAt: {
            gte: getStartOfLocalDay({ localDate: parseIsoDay(earliest), timeZone }),
            lt: getStartOfLocalDay({ localDate: parseIsoDay(afterWeek(from)), timeZone }),
          },
          personId: { in: recordIds },
          state: { ne: "started" },
        },
      }),
      db.query.enrollments.findMany({
        columns: { endsOn: true, personId: true, startsOn: true },
        where: {
          classId: { ne: classId },
          endsOn: { gte: parseIsoDay(earliest) },
          personId: { in: ids },
          schoolClass: { subjects: { subjectKey } },
        },
      }),
    ]);

    const byId = new Map(enrollments.map((one) => [one.id, one]));

    const done = Map.groupBy(works, ({ finishedAt }) => {
      const day = finishedAt && getIsoDay({ now: finishedAt, timeZone });
      return day && getWeekStart({ day, week });
    });

    const weeks = ordered.map((start) => {
      const dates = classDates(calendar, start);
      const end = start === from ? today : addIsoDays({ day: afterWeek(start), days: -1 });

      const there = roster.flatMap((one) => {
        const row = byId.get(one.enrollmentId);

        return !row || toIsoDay(row.startsOn) > end || (row.endsOn && toIsoDay(row.endsOn) < end)
          ? []
          : [{ ...one, row }];
      });

      const hereIds = new Set(there.map(({ personId }) => personId));

      // What somebody did under a record joined to theirs is theirs, in each week they have a place of their own.
      const whoseIs = (one: { personId: string }) => {
        const { personId } = toOwner(one);
        return hereIds.has(personId) ? personId : one.personId;
      };

      const ofWeek = Map.groupBy(done.get(start) ?? [], whoseIs);

      const students = there.flatMap(({ enrollmentId, name, personId, row }) => {
        if (whoseIs({ personId }) !== personId) {
          return [];
        }

        const prior = previous.find(
          (old) =>
            old.personId === personId &&
            old.endsOn &&
            addIsoDays({ day: toIsoDay(old.endsOn), days: 1 }) === toIsoDay(row.startsOn),
        );

        const joined = toIsoDay(prior?.startsOn ?? row.startsOn);

        return [
          {
            enrollmentId,
            name,
            personId,
            target: askedMinutes({ dates, enrollmentId, from: start, joined, rules: weekly }),
            ...practiceDays({ from: start, timeZone, works: ofWeek.get(personId) ?? [] }),
          },
        ];
      });

      const rule = findClassRule(weekly.filter((one) => one.from <= start));
      const minutes = dates.length > 0 ? (rule?.minutes ?? 0) : 0;

      return { from: start, minutes, students };
    });

    return {
      canExport: may("change", "exports"),
      canTeach: may("change", "teaching"),
      classId,
      courseId,
      language: language.to,
      own: listOwnAmounts(weekly),
      rule: findClassRule(weekly),
      starts: beginsOn({ calendar, from, rules: weekly, today }),
      weeks,
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

export type LanguageWeeks = z.output<typeof seeLanguageWeeks.output>;

export async function readMyWeek(given: SelfInClass, classSubjectId: string) {
  const {
    db,
    now,
    school: { timeZone },
    actor: { personId },
    target: { classId },
  } = given;

  const self = await findSelfInClass(given);

  if (!self || !self.isYearOpen) {
    return refuse("notForYou");
  }

  const { calendar, from, weekly, subjectKey } = await readWeek({
    classId,
    classSubjectId,
    db,
    now,
    timeZone,
  });

  const { id: enrollmentId, startsOn } = self.student;
  const dates = classDates(calendar, from);

  const personIds = await listPersonIds(db, personId);

  const [previous, works] = await Promise.all([
    db.query.enrollments.findFirst({
      columns: { startsOn: true },
      where: {
        classId: { ne: self.student.classId },
        endsOn: { eq: parseIsoDay(addIsoDays({ day: toIsoDay(startsOn), days: -1 })) },
        personId,
        schoolClass: { subjects: { subjectKey } },
      },
    }),
    db.query.works.findMany({
      columns: { finishedAt: true, seconds: true },
      where: {
        assignment: { classSubject: { subjectKey }, kind: "lesson" },
        finishedAt: { gte: getStartOfLocalDay({ localDate: parseIsoDay(from), timeZone }) },
        personId: { in: personIds },
        state: { ne: "started" },
      },
    }),
  ]);

  const joined = toIsoDay(previous?.startsOn ?? startsOn);
  const target = askedMinutes({ dates, enrollmentId, from, joined, rules: weekly });
  const { minutes } = practiceDays({ from, timeZone, works });
  return { minutes, target };
}
