import "server-only";
import { tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList, defineSchoolRead } from "../access/define-school-capability";
import { shaped } from "../access/shaped";
import { getFullName } from "../day/shown-name";
import { listPersonIds } from "../people/person-ids";
import { showLessonTry, toLessonRun } from "../work/start-lesson";
import { loadLessonToTake, mayTakeLesson } from "./find-course-to-take";
import { getTrainingSeed, readOpenTraining } from "./training-try";

const DAYS_COUNTED = 365;

/** `code` opens it on zoonk.com, for whoever it belongs to and for anyone who checks it. */
const trainingCertificateSchema = z
  .object({
    code: z.string(),
    completedOn: z.iso.date(),
    courseId: uuidSchema(),
    minutes: z.int(),
    title: z.string(),
  })
  .meta({ id: "SchoolTrainingCertificate" });

const minutesSchema = z.object({ minutes: z.int() });

type CertificateRow = {
  code: string;
  completedOn: Date | null;
  details: unknown;
  key: string;
  title: string | null;
};

/** None for one that isn't earned yet, which a school never gives. */
function toCertificates({ code, completedOn, details, key, title }: CertificateRow) {
  const { minutes } = minutesSchema.parse(details);

  return completedOn
    ? [{ code, completedOn: toIsoDay(completedOn), courseId: key, minutes, title: title ?? "" }]
    : [];
}

/** What someone did of their own training: which lessons, for how long, and what they finished. */
export const seeTraining = defineSchoolRead({
  area: "teaching",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeTraining",
  needsLessons: true,
  output: z.object({
    certificates: z.array(trainingCertificateSchema),
    lessons: z.array(
      z.object({
        courseId: uuidSchema(),
        isDone: z.boolean(),
        lessonId: uuidSchema(),
        /** The version that's open. Null when none is. */
        openVersion: z.int().nullable(),
        seconds: z.int(),
      }),
    ),
  }),
  run: async ({ actor, db }) => {
    const ids = await listPersonIds(db, actor.personId);

    const lessons = await db.query.trainingLessons.findMany({
      orderBy: { updatedAt: "desc" },
      where: { personId: { in: [...ids] } },
    });

    const certificates = await db.query.certificates.findMany({
      orderBy: { completedOn: "desc" },
      where: { holderId: { in: [...ids] } },
    });

    return {
      certificates: certificates.flatMap((row) => toCertificates(row)),
      lessons: lessons.map(({ courseId, finishedAt, lessonId, place, seconds, version }) => ({
        courseId,
        isDone: finishedAt !== null,
        lessonId,
        openVersion: place === null ? null : version,
        seconds,
      })),
    };
  },
  target: ({ schoolId }) => ({ ownAt: schoolId }),
});

/** A lesson as its teacher left it. It starts nothing. */
export const seeTrainingLesson = defineSchoolRead({
  area: "teaching",
  input: z.strictObject({
    courseId: uuidSchema(),
    lessonId: uuidSchema(),
    schoolId: uuidSchema(),
    version: z.int().positive(),
  }),
  load: loadLessonToTake,
  name: "seeTrainingLesson",
  needsLessons: true,
  output: z.object({
    learnerId: uuidSchema(),
    played: z
      .object({
        lesson: shaped("PlayableLesson"),
        /** Null before they start. */
        run: shaped("GivenLessonRun").nullable(),
      })
      .nullable(),
  }),
  run: async ({ actor: { personId }, db, loaded: { course, played } }, { lessonId, version }) => {
    if (!played || !(await mayTakeLesson({ course, db, lessonId, personId }))) {
      return { learnerId: personId, played: null };
    }

    const row = await db.query.trainingLessons.findFirst({ where: { lessonId, personId } });

    const { lesson, rows } = played;
    const open = row?.version === version && row.place !== null ? row : null;

    return {
      learnerId: personId,
      played: {
        lesson: showLessonTry({ lesson, seed: open ? getTrainingSeed(open) : lessonId }),
        run:
          open &&
          (await toLessonRun({
            ...readOpenTraining(open),
            lesson,
            readsNext: "nobody",
            replay: open.finishedAt !== null,
            rows,
            runId: open.id,
            startedAt: open.startedAt,
          })),
      },
    };
  },
  target: ({ schoolId }) => ({ ownAt: schoolId }),
});

/**
 * The training a school's teachers finished in the last year, by person, or a town's by school. The time is what
 * these courses took, so it adds up to what's listed. Of one teacher it says only what they finished: never how far
 * they are, how long a lesson took them or what they answered.
 */
export const listTrainingHours = defineSchoolList({
  area: "results",
  from: () => "everySchool",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listTrainingHours",
  needsLessons: true,
  output: z.object({
    finished: z.array(
      trainingCertificateSchema
        .omit({ courseId: true })
        .extend({ name: z.string(), personId: z.string() }),
    ),
    isTown: z.boolean(),
    schools: z.array(z.object({ id: z.string(), minutes: z.int(), name: z.string() })),
  }),
  run: async ({ now, reach, schools }, { schoolId }) => {
    const asked = schools.find(({ id }) => id === schoolId);
    const isTown = asked?.kind === "network";
    // A town's office reads its schools' hours, whichever of them it asks about.
    const isFromTown = isTown || schools.some(({ id }) => id === asked?.parentId);

    // Only the schools whose results are this person's to see have anybody here.
    const reached = await reach.schoolPeople
      .select(
        { schoolId: tables.schoolPeople.schoolId },
        { OR: [{ schoolId }, { school: { parentId: schoolId } }] },
      )
      .groupBy(tables.schoolPeople.schoolId);

    const ids = reached.map((person) => person.schoolId);
    const own = schools.filter(({ id }) => ids.includes(id));
    const since = new Date(now.getTime() - DAYS_COUNTED * MS_PER_DAY);

    const given = await reach.certificates.findMany({
      orderBy: { completedOn: "desc" },
      where: { completedOn: { gte: since }, issuerId: { in: ids } },
    });

    // The same ones for both, so a school and its town read one number. A student's certificate is no training.
    const people = await reach.schoolPeople.findMany({
      where: { id: { in: given.flatMap(({ holderId }) => holderId ?? []) }, trainingLessons: true },
    });

    const finished = given.flatMap((row) => {
      const person = people.find(({ id }) => id === row.holderId);

      return person
        ? toCertificates(row).map((one) => ({ person, schoolId: row.issuerId, ...one }))
        : [];
    });

    const bySchool = Map.groupBy(finished, (one) => one.schoolId);

    return {
      finished: isFromTown
        ? []
        : finished
            .map(({ person, ...one }) => ({
              ...one,
              name: getFullName(person),
              personId: person.id,
            }))
            .toSorted((a, b) => a.name.localeCompare(b.name)),
      isTown,
      schools: own
        .map(({ id, name }) => ({
          id,
          minutes: (bySchool.get(id) ?? []).reduce((sum, { minutes }) => sum + minutes, 0),
          name,
        }))
        .filter(({ id, minutes }) => !isTown || id !== schoolId || minutes > 0)
        .toSorted((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    };
  },
});

export const seeTrainingStart = defineSchoolRead({
  area: "teaching",
  forChangers: true,
  input: z.strictObject({ runId: uuidSchema(), schoolId: uuidSchema() }),
  name: "seeTrainingStart",
  needsLessons: true,
  output: z.date().nullable(),
  run: async ({ actor, db }, { runId }) => {
    const row = await db.query.trainingLessons.findFirst({
      columns: { startedAt: true },
      where: { id: runId, personId: actor.personId },
    });

    return row?.startedAt ?? null;
  },
  target: ({ schoolId }) => ({ ownAt: schoolId }),
});
