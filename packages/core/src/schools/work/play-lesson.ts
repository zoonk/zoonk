import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { libraryLessonCompletionInputSchema } from "../../lesson-player/completion-input-contract";
import { lessonClockInputSchema } from "../../lesson-player/lesson-clock-contract";
import { lessonPlaceSchema } from "../../lesson-player/lesson-place-contract";
import { loadCourseLessons } from "../../library/courses/load-course-lessons";
import { readCurrentLessonVersion } from "../../library/lessons/lesson-versions";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { askSchoolNow } from "../access/run-school-capability";
import { shaped } from "../access/shaped";
import { readCourseHome } from "../courses/find-course";
import { isCourseOf } from "../courses/followed-course";
import { oweSchoolWork } from "../due/school-due";
import { classGoalSchema, readClassGoal } from "../goal/class-goal";
import { answerLesson } from "./answer-given-lesson";
import { lessonAnswerInput, lessonAnswerOutput, loadAnsweredScreen } from "./answer-lesson";
import { findClassCourse, readOpenLessons } from "./class-course";
import { findLessonPlayer, lessonAtVersion, lessonInAssignment } from "./find-lesson-player";
import { finishGivenLesson, finishedLessonFields } from "./finish-lesson";
import { openClassLesson } from "./give-lesson";
import { loadGivenRows, loadGivenScreens } from "./given-lesson";
import { loadToPlay } from "./load-to-play";
import { moveLessonClock, saveLessonPlace } from "./move-in-lesson";
import { isOldEnough } from "./old-enough";
import { seeLessonStart } from "./see-lesson";
import { startGivenLesson, toGivenRun } from "./start-lesson";
import { findSelfInClass } from "./student-in-class";

const STUDENT = ["student"] as const;
const inWork = { workId: uuidSchema(), ...lessonAtVersion };

export const startLesson = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: lessonInAssignment,
  isOnPhone: true,
  isOwnWork: true,
  load: loadToPlay,
  name: "startLesson",
  needsLessons: true,
  output: z.object({ clockId: uuidSchema(), run: shaped("GivenLessonRun") }),
  run: async (given, sent) => {
    const player = await findLessonPlayer(given, sent);

    if (!player) {
      return refuse("notForYou");
    }

    const { found, loaded } = player;

    if (!found.isYearOpen) {
      return refuse("yearClosed");
    }

    const { db, now } = given;
    const { assignmentId } = sent;
    const { student } = found;
    const started = await startGivenLesson({ assignmentId, db, now, student });

    if (!started) {
      return refuse("notForYou");
    }

    const { lesson, rows, path } = loaded;

    if (path) {
      const index = path.lessons.findIndex((one) => one.id === lesson.id);
      const ahead = path.lessons.slice(index + 1).find((one) => !one.isHeld);

      if (index !== -1 && ahead && !ahead.ready) {
        await oweSchoolWork(db, { dueAt: now, kind: "writeLanguageLesson", rowId: ahead.id });
      }
    }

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
    const [course, lessons, version] = await Promise.all([
      readCourseHome(courseId),
      loadCourseLessons(courseId),
      readCurrentLessonVersion(lessonId),
    ]);

    return {
      course,
      lessons,
      loaded: version ? await loadToPlay({ lessonId, version }) : null,
      version,
    };
  },
  name: "openNextLesson",
  needsLessons: true,
  output: z.object({ assignmentId: uuidSchema() }),
  run: async (given, { classSubjectId, lessonId }) => {
    const { actor, db, target } = given;
    const { course, lessons, loaded, version } = given.loaded;
    const { classId } = target;
    const found = await findSelfInClass(given);

    if (
      !classId ||
      !found?.isYearOpen ||
      !loaded ||
      !version ||
      found.age === null ||
      !isOldEnough({ age: found.age, stage: loaded.stage })
    ) {
      return refuse("notForYou");
    }

    const { gradeKey } = found.student;
    const followed = await findClassCourse({ classSubjectId, db, gradeKey, rules: found.rules });

    if (!isCourseOf({ course, followed })) {
      return refuse("notForYou");
    }

    const { personId } = actor;
    const { open } = await readOpenLessons({ classSubjectId, db, followed, lessons, personId });

    if (!open.some(({ id }) => id === lessonId)) {
      return refuse("notYet");
    }

    const { id: assignmentId } = await openClassLesson({
      classId,
      classSubjectId,
      db,
      lesson: loaded.lesson,
      version,
      yearEnds: found.yearEnds,
    });

    return { after: {}, before: null, output: { assignmentId } };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

export const answerGivenLesson = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: lessonAnswerInput.extend({ workId: uuidSchema() }).strict(),
  isOwnWork: true,
  load: loadAnsweredScreen,
  name: "answerGivenLesson",
  needsLessons: true,
  output: lessonAnswerOutput,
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
  needsLessons: true,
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
  needsLessons: true,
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
  needsLessons: true,
  output: z.object({
    /** Null when an answer they gave never arrived, so the lesson goes back to it. */
    finished: z.object(finishedLessonFields).nullable(),
    /** What their class does together this week, with this lesson in it. Null when it has nothing, or isn't over. */
    goal: classGoalSchema.nullable(),
  }),
  run: async (
    { db, loaded, now, school },
    { skippedWritingStepIds, unplayableStepIds, workId, ...given },
  ) => {
    const outcome = loaded
      ? await finishGivenLesson({
          db,
          given,
          now,
          screens: loaded,
          skippedWritingStepIds,
          timeZone: school.timeZone,
          unplayableStepIds,
          workId,
        })
      : { status: "notFound" as const };

    if (outcome.status === "notFound") {
      return refuse("notForYou");
    }

    if (outcome.status !== "finished") {
      return { after: {}, before: null, output: { finished: null, goal: null } };
    }

    const { classId } = foundRow(
      await db.query.works.findFirst({ columns: { classId: true }, where: { id: workId } }),
    );

    const goal = await readClassGoal({ classId, db, now, timeZone: school.timeZone });
    return { after: {}, before: null, output: { finished: outcome.finished, goal } };
  },
  target: ({ workId }) => ({ work: workId }),
});
