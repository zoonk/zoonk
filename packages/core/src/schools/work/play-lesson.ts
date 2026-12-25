import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { libraryLessonCompletionInputSchema } from "../../lesson-player/completion-input-contract";
import {
  lessonStepCheckInputSchema,
  lessonStepCheckResultSchema,
} from "../../lesson-player/contract";
import { lessonClockInputSchema } from "../../lesson-player/lesson-clock-contract";
import { lessonPlaceSchema } from "../../lesson-player/lesson-place-contract";
import { loadCourseLessons } from "../../library/courses/load-course-lessons";
import { readCurrentLessonVersion } from "../../library/lessons/lesson-versions";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { askSchoolNow } from "../access/run-school-capability";
import { shaped } from "../access/shaped";
import { answerLesson } from "./answer-given-lesson";
import { loadScreen } from "./answer-lesson";
import { findClassCourse, readOpenLessons } from "./class-course";
import { finishGivenLesson } from "./finish-lesson";
import { openClassLesson } from "./give-lesson";
import { loadGivenRows, loadGivenScreens } from "./given-lesson";
import { loadToPlay } from "./load-to-play";
import { moveLessonClock, saveLessonPlace } from "./move-in-lesson";
import { isOldEnough } from "./old-enough";
import { seeLessonStart } from "./see-lesson";
import { startGivenLesson, toGivenRun } from "./start-lesson";
import { findStudentInClass } from "./student-in-class";

const STUDENT = ["student"] as const;
const lessonAtVersion = { lessonId: uuidSchema(), version: z.int().positive() };
const inAssignment = { assignmentId: uuidSchema(), ...lessonAtVersion };
const inWork = { workId: uuidSchema(), ...lessonAtVersion };

export const startLesson = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject(inAssignment),
  isOnPhone: true,
  isOwnWork: true,
  load: loadToPlay,
  name: "startLesson",
  output: z.object({ clockId: uuidSchema(), run: shaped("GivenLessonRun") }),
  run: async ({ actor, db, loaded, now, school, target }, { assignmentId, lessonId, version }) => {
    const { classId } = target;
    const found = await findStudentInClass({ classId, db, now, personId: actor.personId, school });

    const assignment = foundRow(
      await db.query.assignments.findFirst({ where: { id: assignmentId } }),
    );

    if (
      !loaded ||
      !found ||
      assignment.lessonId !== lessonId ||
      assignment.lessonVersion !== version ||
      found.age === null ||
      !isOldEnough({ age: found.age, stage: loaded.stage })
    ) {
      return refuse("notForYou");
    }

    if (!found.isYearOpen) {
      return refuse("yearClosed");
    }

    const started = await startGivenLesson({ assignmentId, db, now, student: found.student });

    if (!started) {
      return refuse("notForYou");
    }

    const { lesson, rows } = loaded;
    const run = await toGivenRun({ ...started, lesson, rows });
    return { after: {}, before: null, output: { clockId: started.clockId, run } };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** Whoever of the class gets there first makes it, for everyone. Later ones find it. */
export const openNextLesson = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    courseId: uuidSchema(),
    lessonId: uuidSchema(),
  }),
  isOnPhone: true,
  isOwnWork: true,
  load: async ({ courseId, lessonId }) => {
    const [lessons, version] = await Promise.all([
      loadCourseLessons(courseId),
      readCurrentLessonVersion(lessonId),
    ]);

    return { lessons, loaded: version ? await loadToPlay({ lessonId, version }) : null, version };
  },
  name: "openNextLesson",
  output: z.object({ assignmentId: uuidSchema() }),
  run: async (
    { actor, db, loaded: { lessons, loaded, version }, now, school, target },
    { classSubjectId, courseId, lessonId },
  ) => {
    const { classId } = target;
    const found = await findStudentInClass({ classId, db, now, personId: actor.personId, school });
    const { gradeKey = "" } = found?.student ?? {};

    if (
      !classId ||
      !found?.isYearOpen ||
      !loaded ||
      !version ||
      (await findClassCourse({ classSubjectId, db, gradeKey })) !== courseId ||
      found.age === null ||
      !isOldEnough({ age: found.age, stage: loaded.stage })
    ) {
      return refuse("notForYou");
    }

    const enrollmentId = found.student.id;
    const { open } = await readOpenLessons({ classSubjectId, db, enrollmentId, lessons });

    if (!open.some(({ id }) => id === lessonId)) {
      return refuse("notYet");
    }

    const { id: assignmentId } = await openClassLesson({
      classId,
      classSubjectId,
      db,
      lesson: loaded.lesson,
      until: found.yearEnds,
      version,
    });

    return { after: {}, before: null, output: { assignmentId } };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

const checked = z.object({ result: lessonStepCheckResultSchema, status: z.literal("checked") });

export const answerGivenLesson = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: lessonStepCheckInputSchema
    .pick({ answer: true, durationMs: true, retryRound: true, usedHelp: true })
    .extend({ attemptId: uuidSchema(), stepId: uuidSchema(), workId: uuidSchema() })
    .strict(),
  isOwnWork: true,
  load: async ({ stepId }) => {
    // Taken before the screen is read, which can reorder two answers sent together.
    const receivedAt = new Date();
    return { receivedAt, screen: await loadScreen(stepId) };
  },
  name: "answerGivenLesson",
  output: z.object({
    outcome: z.union([checked, z.object({ status: z.enum(["invalid", "notFound", "runEnded"]) })]),
  }),
  run: async (
    { db, loaded: { receivedAt, screen }, school },
    { answer, attemptId, durationMs, retryRound, usedHelp, workId },
  ) => ({
    after: {},
    before: null,
    output: {
      outcome: screen
        ? await answerLesson({
            db,
            input: { answer, attemptId, durationMs, retryRound, usedHelp },
            receivedAt,
            screen,
            timeZone: school.timeZone,
            workId,
          })
        : { status: "notFound" as const },
    },
  }),
  target: ({ workId }) => ({ work: workId }),
});

const movedSchema = z
  .object({ status: z.enum(["ignored", "notFound", "updated"]) })
  .meta({ id: "KeptLesson" });

export const keepLessonPlace = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ ...inWork, place: lessonPlaceSchema }),
  isOnPhone: true,
  isOwnWork: true,
  load: ({ lessonId, version }) => loadGivenRows({ lessonId, version }),
  name: "keepLessonPlace",
  output: movedSchema,
  run: async ({ db, loaded: steps }, { place, workId, ...given }) => ({
    after: {},
    before: null,
    output: await saveLessonPlace({ db, given, place, steps, workId }),
  }),
  target: ({ workId }) => ({ work: workId }),
});

export const keepLessonClock = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: lessonClockInputSchema,
  isOnPhone: true,
  isOwnWork: true,
  name: "keepLessonClock",
  output: movedSchema,
  run: async ({ db }, input) => ({
    after: {},
    before: null,
    output: await moveLessonClock({ db, input }),
  }),
  target: ({ runId }) => ({ work: runId }),
});

export const finishLesson = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: libraryLessonCompletionInputSchema
    .pick({ skippedWritingStepIds: true, unplayableStepIds: true })
    .extend(inWork)
    .strict(),
  isOnPhone: true,
  isOwnWork: true,
  load: async ({ lessonId, version, workId }) => {
    const start = await askSchoolNow(seeLessonStart, { workId });

    return start.status === "ready"
      ? loadGivenScreens({ lessonId, since: start.data, version })
      : null;
  },
  name: "finishLesson",
  output: z.object({
    /** Null when an answer they gave never arrived, so the lesson goes back to it. */
    finished: z.object({ right: z.int(), waiting: z.int(), wrong: z.int() }).nullable(),
  }),
  run: async (
    { db, loaded, now },
    { skippedWritingStepIds, unplayableStepIds, workId, ...given },
  ) => {
    const outcome = loaded
      ? await finishGivenLesson({
          db,
          given,
          now,
          screens: loaded,
          skippedWritingStepIds,
          unplayableStepIds,
          workId,
        })
      : { status: "notFound" as const };

    if (outcome.status === "notFound") {
      return refuse("notForYou");
    }

    return {
      after: {},
      before: null,
      output: { finished: outcome.status === "finished" ? outcome.finished : null },
    };
  },
  target: ({ workId }) => ({ work: workId }),
});
