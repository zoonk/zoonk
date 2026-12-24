import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { listExpectedStudents } from "../attendance/expected-students";
import { toDate } from "../day/day-date";
import { shownNameSchema } from "../day/see-class";
import { listOwnLessonIds } from "../library/own-lessons";
import { buildCalendar } from "../places/calendar";
import { localizedSchema } from "../places/place-schema";
import { findClassCourse } from "./class-course";
import { listAskedItems, listClassLessons } from "./class-place";
import { listDueDays } from "./due-days";
import { readClassToGive } from "./given-to";

const toGiveSchema = z.object({
  /** The bank's questions this class was already asked in this subject. */
  askedItemIds: z.array(z.string()),
  className: z.string(),
  /** The course each grade of the class follows, with how old its students are. */
  courses: z.array(z.object({ age: z.int(), courseId: z.string(), gradeKey: z.string() })),
  dueDays: z.array(z.iso.date()),
  languages: z.array(z.string()),
  /** The last day of the year. */
  lastDay: z.iso.date(),
  /** Lessons the class was given or taught. */
  lessonIds: z.array(z.string()),
  /** The school's own lessons for this subject in this class's grades. */
  ownLessonIds: z.array(z.string()),
  schoolId: z.string(),
  students: z.array(
    z.object({
      /** How old their grade is. */
      age: z.int().nullable(),
      enrollmentId: z.string(),
      name: shownNameSchema,
      personId: z.string(),
    }),
  ),
  subjectKey: z.string(),
  subjectName: localizedSchema,
  today: z.iso.date(),
});

/** What's needed to pick what to give a class in one subject, to whom and by when. */
export const seeToGive = defineSchoolRead({
  area: "work",
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  name: "seeToGive",
  output: toGiveSchema.nullable(),
  run: async ({ db, may, now, school, target }, { classSubjectId }) => {
    const { classId } = target;

    // Someone who only looks has nothing to pick, and a closed year takes nothing.
    if (!classId || !may("change", "work")) {
      return null;
    }

    const { ageOf, enrollments, isYearOpen, rules, schoolClass, today } = await readClassToGive({
      classId,
      db,
      now,
      school,
    });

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

    return {
      askedItemIds: await listAskedItems({ classSubjectId, db }),
      className: schoolClass.name,
      courses,
      dueDays: listDueDays({
        calendar: buildCalendar({ grade: schoolClass.gradeKeys[0] ?? "", rules }),
        today,
      }),
      languages: rules.languages,
      lastDay: rules.ends,
      lessonIds: await listClassLessons({ classSubjectId, db }),
      ownLessonIds: await listOwnLessonIds({ db, gradeKeys: schoolClass.gradeKeys, subjectKey }),
      schoolId: school.id,
      students: students.map((student) => {
        const { gradeKey = "" } = enrollments.find(({ id }) => id === student.enrollmentId) ?? {};
        return { ...student, age: ageOf(gradeKey) };
      }),
      subjectKey,
      subjectName: rules.subjects.find(({ key }) => key === subjectKey)?.name ?? { en: subjectKey },
      today,
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
