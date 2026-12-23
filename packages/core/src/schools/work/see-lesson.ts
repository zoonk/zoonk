import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { loadCourseLessons } from "../../library/courses/load-course-lessons";
import { defineSchoolRead } from "../access/define-school-capability";
import { mayUseAi } from "../ai/may-use-ai";
import { findClassCourse, findNextLesson, isOldEnough } from "./class-course";
import { loadToPlay } from "./load-to-play";
import { type GivenLessonRun, readGivenLesson, showGivenLesson, toGivenRun } from "./start-lesson";
import { findStudentInClass } from "./student-in-class";

const STUDENT = ["student"] as const;
const lessonAtVersion = { lessonId: uuidSchema(), version: z.int().positive() };
const inAssignment = { assignmentId: uuidSchema(), ...lessonAtVersion };

/** What the page needs to know before it can read the lesson itself. */
export const seeGivenWork = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeGivenWork",
  output: z.object({
    classSubjectId: uuidSchema(),
    courseId: uuidSchema().nullable(),
    lesson: z.object(lessonAtVersion).nullable(),
  }),
  run: async ({ actor, db, target }, { assignmentId }) => {
    const { classId, classSubjectId, lessonId, lessonVersion } =
      await db.assignment.findUniqueOrThrow({ where: { id: assignmentId } });

    const { personId } = actor;
    const found = await findStudentInClass({ classId: target.classId ?? classId, db, personId });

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
  load: loadToPlay,
  name: "seeGivenLesson",
  output: z.object({
    given: z
      .object({
        /** Whether a model may help with it now, asked again before each time it does. */
        isAiOn: z.boolean(),
        lesson: z.custom<PlayableLibraryLesson>(),
        /** Null before they start. */
        run: z.custom<GivenLessonRun>().nullable(),
      })
      .nullable(),
    learnerId: uuidSchema(),
  }),
  run: async ({ actor, db, loaded, now, school, target }, { assignmentId, lessonId, version }) => {
    const { personId } = actor;
    const assignment = await db.assignment.findUniqueOrThrow({ where: { id: assignmentId } });
    const found = await findStudentInClass({ classId: target.classId, db, personId });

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

    const { lesson, screens } = loaded;
    const enrollmentId = found.student.id;
    const { answers, round, work } = await readGivenLesson({ assignmentId, db, enrollmentId });

    return {
      given: {
        isAiOn: await mayUseAi({ db, enrollmentId, now, school }),
        lesson: showGivenLesson({ enrollmentId, lesson, round }),
        run: work && (await toGivenRun({ answers, lesson, screens, work })),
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
  load: ({ courseId }) => loadCourseLessons(courseId),
  name: "seeNextLesson",
  output: z.object({ lesson: z.object({ id: uuidSchema(), title: z.string() }).nullable() }),
  run: async ({ actor, db, loaded, target }, { classSubjectId, courseId }) => {
    const { classId } = target;
    const found = await findStudentInClass({ classId, db, personId: actor.personId });
    const { gradeKey = "", id: enrollmentId = "" } = found?.student ?? {};

    if (!found || (await findClassCourse({ classSubjectId, db, gradeKey })) !== courseId) {
      return { lesson: null };
    }

    return { lesson: await findNextLesson({ classSubjectId, db, enrollmentId, lessons: loaded }) };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/** Who did a given lesson and how it went, for the teacher. No order says who's better. */
export const seeLessonWorks = defineSchoolRead({
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeLessonWorks",
  output: z.object({
    students: z.array(
      z.object({
        enrollmentId: uuidSchema(),
        right: z.int(),
        state: z.enum(["finished", "handedIn", "started"]),
        waiting: z.int(),
        wrong: z.int(),
      }),
    ),
  }),
  run: async ({ db }, { assignmentId }) => {
    const works = await db.work.findMany({
      orderBy: [{ enrollmentId: "asc" }, { try: "asc" }],
      select: {
        answers: { select: { questionKey: true, verdict: true }, where: { round: 1 } },
        enrollmentId: true,
        state: true,
      },
      where: { assignmentId, try: 1 },
    });

    return {
      students: works.map(({ answers, enrollmentId, state }) => {
        const count = (verdict: string) =>
          answers.filter((answer) => answer.verdict === verdict).length;

        return {
          enrollmentId,
          right: count("right"),
          state,
          waiting: count("waiting"),
          wrong: count("wrong"),
        };
      }),
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
