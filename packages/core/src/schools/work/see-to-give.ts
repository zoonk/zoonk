import "server-only";
import { foundRow } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { isToolForGrades } from "../ai/may-use-ai";
import { listClassmates, readInClassNow } from "../attendance/expected-students";
import { nameCourse } from "../classes/name-courses";
import { findCourseIds } from "../courses/find-course";
import { followedCourseSchema } from "../courses/followed-course";
import { shownNameSchema } from "../day/see-class";
import { listOwnLessonIds } from "../library/own-lessons";
import { buildCalendar } from "../places/calendar";
import { localizedSchema } from "../places/place-schema";
import { hasLessons } from "../plans/school-plan";
import { readTestRules } from "../tests/test-rules";
import { listClassCourses } from "./class-course";
import { listAskedItems, listClassLessons, listGivenToClass } from "./class-place";
import { listDueDays } from "./due-days";
import { readClassToGive } from "./given-to";
import { readJustTaught, readLastItems } from "./last-items";

const toGiveSchema = z.object({
  /** The bank's questions this class was already asked in this subject. */
  askedItemIds: z.array(z.string()),
  /** The school lets students of a grade in this class be heard reading aloud. */
  canListen: z.boolean(),
  className: z.string(),
  /** The course each grade of the class follows, with how old its students are. It has no id before it's written. */
  courses: z.array(followedCourseSchema.extend({ age: z.int(), gradeKey: z.string() })),
  dueDays: z.array(z.iso.date()),
  /** What the whole class was given: lessons, and skills to practice. */
  given: z.object({ lessonIds: z.array(z.string()), skillIds: z.array(z.string()) }),
  gradeKeys: z.array(z.string()),
  /** The year's first test was given here already. */
  hadFirstTest: z.boolean(),
  /** The school has our lessons, and all that comes with them. */
  hasLessons: z.boolean(),
  /** The official topics its last class finished, when that was this week. */
  justTaughtIds: z.array(z.string()),
  languages: z.array(z.string()),
  /** The last day of the year. */
  lastDay: z.iso.date(),
  /** The official topics it had last in this subject. */
  lastItemIds: z.array(z.string()),
  /** Lessons the class was given or taught. */
  lessonIds: z.array(z.string()),
  /** Its students may open lessons the class hasn't reached. */
  mayGoAhead: z.boolean(),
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
  complete: async (seen) =>
    seen && { ...(await nameCourse(seen)), courses: await findCourseIds(seen.courses) },
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  name: "seeToGive",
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

    const { mayGoAhead, subjectKey } = foundRow(
      await db.query.classSubjects.findFirst({ where: { id: classSubjectId } }),
    );

    const students = await listClassmates({
      db,
      school,
      where: await readInClassNow({ classId, db, now, school }),
    });

    const courses = await listClassCourses({
      classSubjectId,
      db,
      given: { ageOf, rules, schoolClass },
    });

    const tests = await db.query.assignments.findMany({
      columns: {
        createdAt: true,
        givenById: true,
        id: true,
        roundTestId: true,
        rules: true,
        title: true,
      },
      orderBy: { createdAt: "desc" },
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
      given: await listGivenToClass({ classSubjectId, db }),
      gradeKeys: schoolClass.gradeKeys,
      hadFirstTest: tests.some((test) => isGiven(test) && isFirst(test)),
      hasLessons: hasLessons(school.plan),
      justTaughtIds: await readJustTaught({ classSubjectId, day: today, db }),
      languages: rules.languages,
      lastDay: rules.ends,
      lastItemIds: await readLastItems({ classSubjectId, day: parseIsoDay(today), db }),
      lessonIds: await listClassLessons({ classSubjectId, db }),
      mayGoAhead,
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
        // A copy of a test many classes take is its office's, and waits on Today.
        .filter((test) => !isGiven(test) && test.roundTestId === null)
        .map((test) => ({ id: test.id, isFirst: isFirst(test), title: test.title ?? "" })),
      today,
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
