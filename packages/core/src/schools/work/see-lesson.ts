import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { loadCourseLessons } from "../../library/courses/load-course-lessons";
import { defineSchoolRead } from "../access/define-school-capability";
import { shaped } from "../access/shaped";
import { mayUseAi } from "../ai/may-use-ai";
import { shownSigningSchema } from "../places/signing-schema";
import { readSigning } from "../signing/read-signing";
import { findClassCourse, readOpenLessons } from "./class-course";
import { loadToPlay } from "./load-to-play";
import { isOldEnough } from "./old-enough";
import { readGivenLesson, showGivenLesson, toGivenRun } from "./start-lesson";
import { findStudentInClass } from "./student-in-class";

const STUDENT = ["student"] as const;
const lessonAtVersion = { lessonId: uuidSchema(), version: z.int().positive() };
const inAssignment = { assignmentId: uuidSchema(), ...lessonAtVersion };

/** What the page needs to know before it can read the lesson itself. */
export const seeGivenWork = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOnPhone: true,
  name: "seeGivenWork",
  output: z.object({
    classSubjectId: uuidSchema(),
    courseId: uuidSchema().nullable(),
    lesson: z.object(lessonAtVersion).nullable(),
  }),
  run: async ({ actor, db, now, school, target }, { assignmentId }) => {
    const { classId, classSubjectId, lessonId, lessonVersion } = foundRow(
      await db.query.assignments.findFirst({ where: { id: assignmentId } }),
    );

    const { personId } = actor;

    const found = await findStudentInClass({
      classId: target.classId ?? classId,
      db,
      now,
      personId,
      school,
    });

    return {
      classSubjectId,
      courseId:
        found && (await findClassCourse({ classSubjectId, db, gradeKey: found.student.gradeKey })),
      lesson: lessonId && lessonVersion ? { lessonId, version: lessonVersion } : null,
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** The lesson as this student's try shows it, with what they've answered. It starts nothing. */
export const seeGivenLesson = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject(inAssignment),
  isOnPhone: true,
  load: loadToPlay,
  name: "seeGivenLesson",
  output: z.object({
    given: z
      .object({
        /** Whether a model may help with it now, asked again before each time it does. */
        isAiOn: z.boolean(),
        lesson: shaped("PlayableLesson"),
        /** Null before they start. */
        run: shaped("GivenLessonRun").nullable(),
        /** What signs its words. Null for a lesson from a teacher's own file, which may name somebody. */
        signing: shownSigningSchema.nullable(),
      })
      .nullable(),
    learnerId: uuidSchema(),
  }),
  run: async ({ actor, db, loaded, now, school, target }, { assignmentId, lessonId, version }) => {
    const { personId } = actor;

    const assignment = foundRow(
      await db.query.assignments.findFirst({ where: { id: assignmentId } }),
    );

    const found = await findStudentInClass({ classId: target.classId, db, now, personId, school });

    if (
      !loaded ||
      !found ||
      assignment.lessonId !== lessonId ||
      assignment.lessonVersion !== version ||
      found.age === null ||
      !isOldEnough({ age: found.age, stage: loaded.stage })
    ) {
      return { given: null, learnerId: personId };
    }

    const { lesson, rows } = loaded;
    const enrollmentId = found.student.id;
    const { answers, round, work } = await readGivenLesson({ assignmentId, db, enrollmentId });

    return {
      given: {
        isAiOn: await mayUseAi({ db, enrollmentId, now, school }),
        lesson: showGivenLesson({ enrollmentId, lesson, round }),
        run: work && (await toGivenRun({ answers, lesson, rows, work })),
        signing:
          (await db.$count(tables.ownLessons, eq(tables.ownLessons.id, lessonId))) === 0
            ? await readSigning({
                classSubjectId: assignment.classSubjectId,
                db,
                language: lesson.language,
                personId,
                school,
              })
            : null,
      },
      learnerId: personId,
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

export const seeNextLesson = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ classSubjectId: uuidSchema(), courseId: uuidSchema() }),
  isOnPhone: true,
  load: ({ courseId }) => loadCourseLessons(courseId),
  name: "seeNextLesson",
  output: z.object({ lesson: z.object({ id: uuidSchema(), title: z.string() }).nullable() }),
  run: async ({ actor, db, loaded, now, school, target }, { classSubjectId, courseId }) => {
    const { classId } = target;
    const found = await findStudentInClass({ classId, db, now, personId: actor.personId, school });
    const { gradeKey = "", id: enrollmentId = "" } = found?.student ?? {};

    if (!found || (await findClassCourse({ classSubjectId, db, gradeKey })) !== courseId) {
      return { lesson: null };
    }

    const { next } = await readOpenLessons({ classSubjectId, db, enrollmentId, lessons: loaded });
    return { lesson: next };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

export const seeLessonStart = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  forChangers: true,
  input: z.strictObject({ workId: uuidSchema() }),
  name: "seeLessonStart",
  output: z.date(),
  run: async ({ db }, { workId }) => {
    const work = foundRow(
      await db.query.works.findFirst({ columns: { startedAt: true }, where: { id: workId } }),
    );

    return work.startedAt;
  },
  target: ({ workId }) => ({ work: workId }),
});
