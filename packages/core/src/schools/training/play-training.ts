import "server-only";
import { eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type GivenCertificate,
  giveSchoolCertificate,
} from "../../certificates/give-school-certificate";
import { type TrainingCourse, loadCatalogCourse } from "../../courses/training-courses";
import { advanceLessonPlace } from "../../lesson-player/_utils/advance-lesson-place";
import { moveClock } from "../../lesson-player/_utils/move-clock";
import {
  lessonStepCheckInputSchema,
  lessonStepCheckResultSchema,
} from "../../lesson-player/contract";
import { lessonClockInputSchema } from "../../lesson-player/lesson-clock-contract";
import { lessonPlaceSchema } from "../../lesson-player/lesson-place-contract";
import { toStudiedMinutes } from "../../progress/studied-minutes";
import { type SchoolActor, defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { askSchoolNow } from "../access/run-school-capability";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { shaped } from "../access/shaped";
import { getFullName } from "../day/shown-name";
import { listPersonIds } from "../people/person-ids";
import { answerLessonTry, loadScreen } from "../work/answer-lesson";
import { stopSitting, tallyLessonTry } from "../work/finish-lesson";
import { loadGivenRows, loadGivenScreens } from "../work/given-lesson";
import { openSitting, toLessonRun } from "../work/start-lesson";
import { loadLessonToTake, mayTakeLesson } from "./find-course-to-take";
import { seeTrainingStart } from "./see-training";
import { holdTraining, readOpenTraining, toOpenPlace } from "./training-try";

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
  load: loadLessonToTake,
  name: "startTraining",
  output: z.object({ clockId: uuidSchema(), run: shaped("GivenLessonRun") }),
  run: async ({ actor, db, loaded: { course, played }, now }, { courseId, lessonId, version }) => {
    const { personId } = actor;

    if (!played || !(await mayTakeLesson({ course, db, lessonId, personId }))) {
      return refuse("notForYou");
    }

    const begun = { courseId, lessonId, personId, version };
    await db.insert(tables.trainingLessons).values(begun).onConflictDoNothing();

    await db.execute(sql`
      SELECT id FROM training_lessons
      WHERE person_id = ${personId}::uuid AND lesson_id = ${lessonId}::uuid FOR UPDATE`);

    const mine = { lessonId, personId };
    const row = foundRow(await db.query.trainingLessons.findFirst({ where: mine }));

    const goesOn = row.place !== null && row.version === version;
    const { answers, sitting: saved } = readOpenTraining(goesOn ? row : { ...row, place: null });
    const startedAt = goesOn ? row.startedAt : now;
    const from = goesOn ? saved : { openedAt: now, timing: EMPTY_TIMING };
    const { clockId, sitting } = openSitting({ now, runId: row.id, sitting: from });

    foundRow(
      await db
        .update(tables.trainingLessons)
        .set({ courseId, place: toOpenPlace({ answers, sitting }), startedAt, version })
        .where(eq(tables.trainingLessons.id, row.id))
        .returning({ id: tables.trainingLessons.id }),
    );

    const { lesson, rows } = played;

    const run = await toLessonRun({
      answers,
      lesson,
      readsNext: "nobody",
      replay: row.finishedAt !== null,
      rows,
      runId: row.id,
      sitting,
      startedAt,
    });

    return { after: {}, before: null, output: { clockId, run } };
  },
  target,
});

const checked = z.object({ result: lessonStepCheckResultSchema, status: z.literal("checked") });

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
  input: z.strictObject({ ...atSchool, clock: lessonClockInputSchema }),
  isOwnWork: true,
  name: "keepTrainingClock",
  output: moved,
  run: async ({ actor: { personId }, db }, { clock }) => {
    const held = await holdTraining({ db, id: clock.runId, personId });
    const timing = held?.isOpen ? moveClock({ input: clock, timing: held.sitting.timing }) : null;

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
}): Promise<GivenCertificate | null> {
  const lessonIds = course.lessons.map((lesson) => lesson.id);
  const { id, lessonId, seconds: spent } = tables.trainingLessons;
  const personIds = await listPersonIds(db, personId);

  const done = await db
    .selectDistinctOn([lessonId], { seconds: spent })
    .from(tables.trainingLessons)
    .where(
      matching.trainingLessons({
        finishedAt: { isNotNull: true },
        lessonId: { in: lessonIds },
        personId: { in: personIds },
      }),
    )
    .orderBy(lessonId, id);

  if (!course.isWhole || done.length < lessonIds.length) {
    return null;
  }

  const person = foundRow(await db.query.schoolPeople.findFirst({ where: { id: personId } }));
  const seconds = done.reduce((sum, row) => sum + row.seconds, 0);

  return giveSchoolCertificate(db, {
    completedOn: getSchoolDay({ now, timeZone: school.timeZone }),
    course,
    details: {
      category: course.category,
      lessonsStudied: lessonIds.length,
      minutes: toStudiedMinutes(seconds),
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
  load: async ({ courseId, lessonId, runId, schoolId, version }) => {
    const start = await askSchoolNow(seeTrainingStart, { runId, schoolId });

    if (start.status !== "ready" || !start.data) {
      return null;
    }

    const [course, screens] = await Promise.all([
      loadCatalogCourse(courseId),
      loadGivenScreens({ lessonId, since: start.data, version }),
    ]);

    return course && screens ? { course, screens } : null;
  },
  name: "finishTraining",
  output: z.object({
    /** Once the last lesson of the course is done. */
    certificate: z
      .object({ code: z.string(), completedOn: z.iso.date(), name: z.string(), title: z.string() })
      .nullable(),
    /** Null when an answer they gave never arrived, so the lesson goes back to it, or when it `hadEnded`. */
    finished: z.object({ right: z.int(), waiting: z.int(), wrong: z.int() }).nullable(),
    /** It ended before this was sent, and its answers were deleted then: only their device has them. */
    hadEnded: z.boolean(),
  }),
  run: async (
    { actor, db, loaded, now, school },
    { courseId, lessonId, runId, skippedWritingStepIds, version },
  ) => {
    const held = await holdTraining({ db, id: runId, personId: actor.personId });

    if (
      !loaded ||
      held?.row.courseId !== courseId ||
      held.lesson.id !== lessonId ||
      held.lesson.version !== version
    ) {
      return refuse("notForYou");
    }

    const { course, screens } = loaded;
    const { answers, isOpen, row, sitting } = held;

    const tallied = tallyLessonTry({
      answers,
      openedAt: sitting.openedAt,
      screens,
      skippedWritingStepIds,
    });

    const hadEnded = !isOpen && row.finishedAt !== null;
    const finished = isOpen && tallied?.isComplete ? { ...tallied.finished, waiting: 0 } : null;

    if (!hadEnded && !finished) {
      return { after: {}, before: null, output: { certificate: null, finished, hadEnded } };
    }

    if (isOpen) {
      await held.close({ now, seconds: stopSitting({ answers, now, sitting }).seconds });
    }

    const given = await giveCertificate({ actor, course, db, now, school });

    return {
      after: {},
      before: null,
      output: {
        certificate: given && {
          code: given.code,
          completedOn: toIsoDay(given.completedOn),
          name: given.publicName ?? "",
          title: course.title,
        },
        finished,
        hadEnded,
      },
    };
  },
  target,
});
