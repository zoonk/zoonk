import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { loadCourseLessons } from "../../library/courses/load-course-lessons";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineSchoolRead } from "../access/define-school-capability";
import { shaped } from "../access/shaped";
import { mayUseAi } from "../ai/may-use-ai";
import { findCourseId, readCourseHome } from "../courses/find-course";
import { followedCourseSchema, isCourseOf } from "../courses/followed-course";
import { shownSigningSchema } from "../places/signing-schema";
import { readSigning } from "../signing/read-signing";
import { findClassCourse, readOpenLessons } from "./class-course";
import { findLessonPlayer, lessonAtVersion, lessonInAssignment } from "./find-lesson-player";
import { loadToPlay } from "./load-to-play";
import { readGivenLesson, showGivenLesson, toGivenRun } from "./start-lesson";
import { findSelfInClass, findStudentInClass } from "./student-in-class";

const STUDENT = ["student"] as const;

/** What the page needs to know before it can read the lesson itself. */
export const seeGivenWork = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  complete: async (given) => ({ ...given, courseId: await findCourseId(given) }),
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOnPhone: true,
  name: "seeGivenWork",
  needsLessons: true,
  output: followedCourseSchema.extend({
    classSubjectId: uuidSchema(),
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

    const followed = found
      ? await findClassCourse({
          classSubjectId,
          db,
          gradeKey: found.student.gradeKey,
          rules: found.rules,
        })
      : { courseId: null, official: null };

    return {
      ...followed,
      classSubjectId,
      lesson: lessonId && lessonVersion ? { lessonId, version: lessonVersion } : null,
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** The lesson as this student's try shows it, with what they've answered. It starts nothing. */
export const seeGivenLesson = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  input: lessonInAssignment,
  isOnPhone: true,
  load: loadToPlay,
  name: "seeGivenLesson",
  needsLessons: true,
  output: z.object({
    given: z
      .object({
        /** Whether a model may help with it now, asked again before each time it does. */
        isAiOn: z.boolean(),
        /** Whether a line they say aloud is heard and checked. Where it isn't, they compare it by ear, and nothing is sent. */
        isHeard: z.boolean(),
        lesson: shaped("PlayableLesson"),
        /** Null before they start. */
        run: shaped("GivenLessonRun").nullable(),
        /** What signs its words. Null for a lesson from a teacher's own file, which may name somebody. */
        signing: shownSigningSchema.nullable(),
      })
      .nullable(),
    learnerId: uuidSchema(),
  }),
  run: async (given, sent) => {
    const { actor, db, now, school } = given;
    const { personId } = actor;
    const player = await findLessonPlayer(given, sent);

    if (!player) {
      return { given: null, learnerId: personId };
    }

    const { assignmentId, lessonId } = sent;

    const {
      assignment,
      found,
      loaded: { lesson, rows },
    } = player;

    const enrollmentId = found.student.id;
    const { answers, round, work } = await readGivenLesson({ assignmentId, db, enrollmentId });

    const asked = { db, enrollmentId, now, school, startedAt: work?.startedAt };

    const isHeard =
      lesson.steps.some((step) => step.kind === "spokenAnswer") &&
      (await mayUseAi({ ...asked, tool: "readAloud" }));

    return {
      given: {
        isAiOn: await mayUseAi(asked),
        isHeard,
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
  load: async ({ courseId }) => {
    const [course, lessons] = await Promise.all([
      readCourseHome(courseId),
      loadCourseLessons(courseId),
    ]);

    return { course, lessons };
  },
  name: "seeNextLesson",
  needsLessons: true,
  output: z.object({
    lesson: z.object({ id: uuidSchema(), picture: lessonIconSchema, title: z.string() }).nullable(),
  }),
  run: async (given, { classSubjectId }) => {
    const { actor, db, loaded } = given;
    const { course, lessons } = loaded;
    const { personId } = actor;
    const found = await findSelfInClass(given);

    if (!found) {
      return { lesson: null };
    }

    const { gradeKey } = found.student;
    const followed = await findClassCourse({ classSubjectId, db, gradeKey, rules: found.rules });

    if (!isCourseOf({ course, followed })) {
      return { lesson: null };
    }

    const { next, open } = await readOpenLessons({
      classSubjectId,
      db,
      followed,
      lessons,
      personId,
    });

    return { lesson: next ?? (Array.isArray(lessons) ? null : (open.at(-1) ?? null)) };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

export const seeLessonStart = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  forChangers: true,
  input: z.strictObject({ workId: uuidSchema() }),
  name: "seeLessonStart",
  needsLessons: true,
  output: z.date(),
  run: async ({ db }, { workId }) => {
    const work = foundRow(
      await db.query.works.findFirst({ columns: { startedAt: true }, where: { id: workId } }),
    );

    return work.startedAt;
  },
  target: ({ workId }) => ({ work: workId }),
});
