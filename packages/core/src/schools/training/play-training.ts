import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { giveSchoolCertificate } from "../../certificates/give-school-certificate";
import { type TrainingCourse, loadTrainingCourse } from "../../courses/training-courses";
import { advanceLessonPlace } from "../../lesson-player/_utils/advance-lesson-place";
import { moveClock } from "../../lesson-player/_utils/move-clock";
import {
  type LessonStepCheckResult,
  lessonStepCheckInputSchema,
  lessonStepCheckResultSchema,
} from "../../lesson-player/contract";
import { lessonClockInputSchema } from "../../lesson-player/lesson-clock-contract";
import { lessonPlaceSchema } from "../../lesson-player/lesson-place-contract";
import { type SchoolActor, defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { getFullName } from "../day/shown-name";
import { listPersonIds } from "../people/person-ids";
import { answerLessonTry, loadScreen } from "../work/answer-lesson";
import { stopSitting, tallyLessonTry } from "../work/finish-lesson";
import { loadGivenRows } from "../work/given-lesson";
import { loadToPlay } from "../work/load-to-play";
import { type GivenLessonRun, openSitting, toLessonRun } from "../work/start-lesson";
import { holdTraining, readOpenTraining, toOpenPlace } from "./training-try";

const SECONDS_PER_MINUTE = 60;

const atSchool = { schoolId: uuidSchema() };
const inRun = { ...atSchool, runId: uuidSchema() };
const target = ({ schoolId }: { schoolId: string }) => ({ ownAt: schoolId });

const EMPTY_TIMING = { activeAt: null, elapsedMs: 0 };

/** Starts a lesson or goes on with it. One that ended opens again from its first screen and adds no time. */
export const startTraining = defineSchoolChange({
  area: "teaching",
  input: z.strictObject({
    ...atSchool,
    courseId: uuidSchema(),
    lessonId: uuidSchema(),
    version: z.int().positive(),
  }),
  isOwnWork: true,
  load: async ({ courseId, lessonId, version }) => {
    const [course, played] = await Promise.all([
      loadTrainingCourse(courseId),
      loadToPlay({ lessonId, version }),
    ]);

    return { course, played };
  },
  name: "startTraining",
  output: z.object({ clockId: uuidSchema(), run: z.custom<GivenLessonRun>() }),
  run: async ({ actor, db, loaded: { course, played }, now }, { courseId, lessonId, version }) => {
    const { personId } = actor;
    const key = { personLesson: { lessonId, personId } };
    const earlier = await db.trainingLesson.count({ where: { courseId, personId } });

    if (
      !played ||
      !course?.lessons.some(({ id }) => id === lessonId) ||
      (!course.isOffered && earlier === 0)
    ) {
      return refuse("notForYou");
    }

    await db.trainingLesson.createMany({
      data: { courseId, lessonId, personId, version },
      skipDuplicates: true,
    });

    await db.$queryRaw`
      SELECT id FROM training_lessons
      WHERE person_id = ${personId}::uuid AND lesson_id = ${lessonId}::uuid FOR UPDATE`;

    const row = await db.trainingLesson.findUniqueOrThrow({ where: key });
    const goesOn = row.place !== null && row.version === version;
    const { answers, sitting: saved } = readOpenTraining(goesOn ? row : { ...row, place: null });
    const startedAt = goesOn ? row.startedAt : now;
    const from = goesOn ? saved : { openedAt: now, timing: EMPTY_TIMING };
    const { clockId, sitting } = openSitting({ now, runId: row.id, sitting: from });

    await db.trainingLesson.update({
      data: { courseId, place: toOpenPlace({ answers, sitting }), startedAt, version },
      where: { id: row.id },
    });

    const { lesson, screens } = played;

    const run = await toLessonRun({
      answers,
      lesson,
      readsNext: "nobody",
      replay: row.finishedAt !== null,
      runId: row.id,
      screens,
      sitting,
      startedAt,
    });

    return { after: {}, before: null, output: { clockId, run } };
  },
  target,
});

const checked = z.object({
  result: z.custom<LessonStepCheckResult>(
    (value) => lessonStepCheckResultSchema.safeParse(value).success,
  ),
  status: z.literal("checked"),
});

export const answerTraining = defineSchoolChange({
  area: "teaching",
  input: lessonStepCheckInputSchema
    .pick({ answer: true, durationMs: true, retryRound: true, usedHelp: true })
    .extend({ ...inRun, attemptId: uuidSchema(), stepId: uuidSchema() })
    .strict(),
  isOwnWork: true,
  load: async ({ stepId }) => {
    // Taken before the screen is read, which can reorder two answers sent together.
    const receivedAt = new Date();
    return { receivedAt, screen: await loadScreen(stepId) };
  },
  name: "answerTraining",
  output: z.object({
    outcome: z.union([checked, z.object({ status: z.enum(["invalid", "notFound", "runEnded"]) })]),
  }),
  run: async (
    { actor: { personId }, db, loaded: { receivedAt, screen } },
    { runId, schoolId: _schoolId, stepId: _stepId, ...input },
  ) => ({
    after: {},
    before: null,
    output: {
      outcome: screen
        ? await answerLessonTry({
            held: await holdTraining({ db, id: runId, personId }),
            input,
            receivedAt,
            screen,
          })
        : { status: "notFound" as const },
    },
  }),
  target,
});

const moved = z.object({ status: z.enum(["ignored", "notFound", "updated"]) });

export const keepTrainingPlace = defineSchoolChange({
  area: "teaching",
  input: z.strictObject({
    ...inRun,
    lessonId: uuidSchema(),
    place: lessonPlaceSchema,
    version: z.int().positive(),
  }),
  isOwnWork: true,
  load: ({ lessonId, version }) => loadGivenRows({ lessonId, version }),
  name: "keepTrainingPlace",
  output: moved,
  run: async ({ actor: { personId }, db, loaded: steps }, { lessonId, place, runId, version }) => {
    const held = await holdTraining({ db, id: runId, personId });
    const isThis = held?.lesson.id === lessonId && held.lesson.version === version;

    const next =
      isThis && held.isOpen
        ? advanceLessonPlace({
            place,
            places: held.sitting.place ? [held.sitting.place] : [],
            steps,
          })
        : null;

    if (next) {
      await held?.keepSitting({ ...held.sitting, place: next });
    }

    const kept = next ? ("updated" as const) : ("ignored" as const);
    return { after: {}, before: null, output: { status: isThis ? kept : ("notFound" as const) } };
  },
  target,
});

/** Time counts only while the lesson is in front of them. */
export const keepTrainingClock = defineSchoolChange({
  area: "teaching",
  input: lessonClockInputSchema.extend(atSchool),
  isOwnWork: true,
  name: "keepTrainingClock",
  output: moved,
  run: async ({ actor: { personId }, db }, { schoolId: _schoolId, ...input }) => {
    const held = await holdTraining({ db, id: input.runId, personId });
    const timing = held?.isOpen ? moveClock({ input, timing: held.sitting.timing }) : null;

    if (timing) {
      await held?.keepSitting({ ...held.sitting, timing });
    }

    const kept = timing ? ("updated" as const) : ("ignored" as const);
    return { after: {}, before: null, output: { status: held ? kept : ("notFound" as const) } };
  },
  target,
});

/** The course's certificate, once every lesson of it is done. Null before that. */
async function giveCertificate({
  actor: { personId },
  course,
  db,
  now,
  school,
}: {
  actor: SchoolActor;
  course: TrainingCourse;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<string | null> {
  const lessonIds = course.lessons.map(({ id }) => id);

  const done = await db.trainingLesson.findMany({
    distinct: ["lessonId"],
    where: {
      finishedAt: { not: null },
      lessonId: { in: lessonIds },
      personId: { in: await listPersonIds(db, personId) },
    },
  });

  if (!course.isWhole || done.length < lessonIds.length) {
    return null;
  }

  const person = await db.schoolPerson.findUniqueOrThrow({ where: { id: personId } });
  const seconds = done.reduce((sum, row) => sum + row.seconds, 0);

  return giveSchoolCertificate(db, {
    completedOn: getSchoolDay({ now, timeZone: school.timeZone }),
    course,
    details: {
      category: course.category,
      lessonsStudied: lessonIds.length,
      minutes: Math.round(seconds / SECONDS_PER_MINUTE),
      topics: course.topics,
    },
    holder: { id: personId, publicName: getFullName(person) },
    // Its town or group stands beside it, since that's who counts the hours.
    issuer: {
      id: school.id,
      name: school.isConfirmed
        ? [school.name, school.networkName].filter(Boolean).join(" · ")
        : null,
    },
    now,
  });
}

/** Ends a lesson: what they answered is deleted, and only how long it took stays. */
export const finishTraining = defineSchoolChange({
  area: "teaching",
  input: z.strictObject({
    ...inRun,
    courseId: uuidSchema(),
    lessonId: uuidSchema(),
    skippedWritingStepIds: z.array(uuidSchema()).optional(),
    version: z.int().positive(),
  }),
  isOwnWork: true,
  load: async ({ courseId, lessonId, version }) => {
    const [course, played] = await Promise.all([
      loadTrainingCourse(courseId),
      loadToPlay({ lessonId, version }),
    ]);

    return { course, played };
  },
  name: "finishTraining",
  output: z.object({
    certificate: z.string().nullable(),
    /** Null when an answer they gave never arrived, so the lesson goes back to it. */
    finished: z.object({ right: z.int(), waiting: z.int(), wrong: z.int() }).nullable(),
  }),
  run: async (
    { actor, db, loaded: { course, played }, now, school },
    { courseId, lessonId, runId, skippedWritingStepIds, version },
  ) => {
    const held = await holdTraining({ db, id: runId, personId: actor.personId });

    if (
      !played ||
      !course ||
      held?.row.courseId !== courseId ||
      held.lesson.id !== lessonId ||
      held.lesson.version !== version
    ) {
      return refuse("notForYou");
    }

    const { answers, isOpen, row, sitting } = held;

    const tallied = tallyLessonTry({
      answers,
      openedAt: sitting.openedAt,
      screens: played.screens,
      skippedWritingStepIds,
    });

    const isDone = isOpen ? tallied?.isComplete : row.finishedAt !== null;

    if (!tallied || !isDone) {
      return { after: {}, before: null, output: { certificate: null, finished: null } };
    }

    if (isOpen) {
      await held.close({ now, seconds: stopSitting({ answers, now, sitting }).seconds });
    }

    const certificate = await giveCertificate({ actor, course, db, now, school });

    return {
      after: {},
      before: null,
      output: { certificate, finished: { ...tallied.finished, waiting: 0 } },
    };
  },
  target,
});
