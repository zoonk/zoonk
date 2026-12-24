import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { isToolForGrades } from "../ai/may-use-ai";
import { listExpectedStudents } from "../attendance/expected-students";
import { nameCourse } from "../classes/name-courses";
import { toDate } from "../day/day-date";
import { shownNameSchema } from "../day/see-class";
import { listOwnLessonIds } from "../library/own-lessons";
import { buildCalendar } from "../places/calendar";
import { localizedSchema } from "../places/place-schema";
import { readTestRules } from "../tests/test-rules";
import { findClassCourse } from "./class-course";
import { listAskedItems, listClassLessons } from "./class-place";
import { listDueDays } from "./due-days";
import { readClassToGive } from "./given-to";

export const toGiveSchema = z.object({
  /** The bank's questions this class was already asked in this subject. */
  askedItemIds: z.array(z.string()),
  /** The school lets students of a grade in this class be heard reading aloud. */
  canListen: z.boolean(),
  className: z.string(),
  /** The course each grade of the class follows, with how old its students are. */
  courses: z.array(z.object({ age: z.int(), courseId: z.string(), gradeKey: z.string() })),
  dueDays: z.array(z.iso.date()),
  gradeKeys: z.array(z.string()),
  /** The year's first test was given here already. */
  hadFirstTest: z.boolean(),
  languages: z.array(z.string()),
  /** The last day of the year. */
  lastDay: z.iso.date(),
  /** Lessons the class was given or taught. */
  lessonIds: z.array(z.string()),
  /** Those since the last test. */
  newLessonIds: z.array(z.string()),
  /** The school's own lessons for this subject in this class's grades. */
  ownLessonIds: z.array(z.string()),
  /** The school's. */
  place: z.string(),
  schoolId: z.string(),
  students: z.array(
    z
      .object({
        /** How old their grade is. */
        age: z.int().nullable(),
        enrollmentId: z.string(),
        name: shownNameSchema,
        personId: z.string(),
      })
      .meta({ id: "StudentToGive" }),
  ),
  subjectKey: z.string(),
  subjectName: localizedSchema,
  /** Tests someone is still making. */
  testDrafts: z.array(
    z.object({ id: z.string(), isFirst: z.boolean(), title: z.string() }).meta({ id: "TestDraft" }),
  ),
  today: z.iso.date(),
});

function isFirst({ rules }: { rules: unknown }): boolean {
  return readTestRules(rules).isFirst;
}

function isGiven({ givenById }: { givenById: string | null }): boolean {
  return givenById !== null;
}

/** What's needed to pick what to give a class in one subject, to whom and by when. */
export const seeToGive = defineSchoolRead({
  area: "work",
  complete: async (seen) => seen && nameCourse(seen),
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  name: "seeToGive",
  notOnPhone: "step",
  output: toGiveSchema.nullable(),
  run: async ({ db, may, now, school, target }, { classSubjectId }) => {
    const { classId } = target;

    // Someone who only looks has nothing to pick, and a closed year takes nothing.
    if (!classId || !may("change", "work")) {
      return null;
    }

    const { ageOf, enrollments, grades, isYearOpen, rules, schoolClass, today } =
      await readClassToGive({ classId, db, now, school });

    if (!isYearOpen) {
      return null;
    }

    const { subjectKey } = await db.classSubject.findUniqueOrThrow({
      where: { id: classSubjectId },
    });

    const students = await listExpectedStudents({
      classId,
      day: toDate(today),
      db,
      expected: null,
      school,
    });

    const courses = [];

    for (const gradeKey of schoolClass.gradeKeys) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const courseId = await findClassCourse({ classSubjectId, db, gradeKey });
      const age = ageOf(gradeKey);

      if (courseId && age !== null) {
        courses.push({ age, courseId, gradeKey });
      }
    }

    const tests = await db.assignment.findMany({
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, givenById: true, id: true, rules: true, title: true },
      where: { classSubjectId, kind: "test" },
    });

    const last = tests.find((test) => isGiven(test) && !isFirst(test));

    return {
      askedItemIds: await listAskedItems({ classSubjectId, db }),
      canListen: isToolForGrades({ grades, school, tool: "readAloud" }),
      className: schoolClass.name,
      courses,
      dueDays: listDueDays({
        calendar: buildCalendar({ grade: schoolClass.gradeKeys[0] ?? "", rules }),
        today,
      }),
      gradeKeys: schoolClass.gradeKeys,
      hadFirstTest: tests.some((test) => isGiven(test) && isFirst(test)),
      languages: rules.languages,
      lastDay: rules.ends,
      lessonIds: await listClassLessons({ classSubjectId, db }),
      newLessonIds: await listClassLessons({ classSubjectId, db, since: last?.createdAt }),
      ownLessonIds: await listOwnLessonIds({ db, gradeKeys: schoolClass.gradeKeys, subjectKey }),
      place: school.place,
      schoolId: school.id,
      students: students.map((student) => {
        const { gradeKey = "" } = enrollments.find(({ id }) => id === student.enrollmentId) ?? {};
        return { ...student, age: ageOf(gradeKey) };
      }),
      subjectKey,
      subjectName: rules.subjects.find(({ key }) => key === subjectKey)?.name ?? { en: subjectKey },
      testDrafts: tests
        .filter((test) => !isGiven(test))
        .map((test) => ({ id: test.id, isFirst: isFirst(test), title: test.title ?? "" })),
      today,
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
