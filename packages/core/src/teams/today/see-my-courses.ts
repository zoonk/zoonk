import { asc, db } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { PRACTICE_MINUTES } from "../../practice/practice-minutes";
import { defineOwnRead } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { readTimeZone } from "../lessons/_utils/read-returns";
import { type Given, countMinutes, getGivenId, listLeft, outlineCourses } from "../lessons/given";
import { readNeeds } from "../lessons/read-needs";
import { listSavedLessons, savedLessonSchema } from "../lessons/saved-lessons";
import { readPictures } from "../pictures/read-pictures";
import { isExcusedOn } from "../required/read-excuse";
import { WORK_NEEDS } from "../work/work-facts";
import { byDayThenLength, getTheirDay } from "./_utils/their-day";

const courseSchema = z.object({
  dueOn: z.date().nullable(),
  givenId: uuidSchema(),
  isDone: z.boolean(),
  isExcused: z.boolean(),
  isRequired: z.boolean(),
  lessons: z.int(),
  minutes: z.int(),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
  /** What's first of what's left of one they were given. */
  waitsFor: z.enum(WORK_NEEDS).nullable(),
});

export type MyCourse = z.output<typeof courseSchema>;

async function listBegunIds(database: OwnDb): Promise<string[]> {
  const [parts, done] = await Promise.all([
    database.query.teamsOwnParts.findMany({
      where: { doneAt: { isNull: true }, workId: { isNull: true } },
    }),
    database.query.teamsWorks.findMany({
      where: { doneOn: { isNotNull: true }, kind: "training" },
    }),
  ]);

  const doneIds = new Set(done.map(({ trainingId }) => trainingId));
  return parts.map(({ trainingId }) => trainingId).filter((id) => !doneIds.has(id));
}

/**
 * What they were given and didn't finish, by its day, then the company's open ones by title, with the ones
 * they began while they were open. One nobody can open yet is on it too, until `outlineCourses` says so.
 */
export async function listMyCourses(database: OwnDb): Promise<Given[]> {
  const [works, begunIds] = await Promise.all([
    database.query.teamsWorks.findMany({
      orderBy: (row) => [asc(row.dueOn), asc(row.id)],
      where: { doneOn: { isNull: true }, kind: "training" },
    }),
    listBegunIds(database),
  ]);

  const givenIds = new Set(works.flatMap(({ trainingId }) => trainingId ?? []));

  const trainings = await database.query.teamsTrainings.findMany({
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: { OR: [{ isOpen: true, state: "ready" }, { id: { in: [...givenIds, ...begunIds] } }] },
  });

  const byId = new Map(trainings.map((training) => [training.id, training]));

  return [
    ...works.flatMap((work) => {
      const training = work.trainingId && byId.get(work.trainingId);
      return training ? [{ training, work }] : [];
    }),
    ...trainings
      .filter(({ id }) => !givenIds.has(id))
      .map((training) => ({ training, work: null })),
  ];
}

/** The company isn't told who takes a course it leaves open to everybody. */
export const seeMyCourses = defineOwnRead({
  input: z.strictObject({}),
  name: "seeMyCourses",
  output: z.object({
    given: z.array(courseSchema),
    open: z.array(courseSchema),
    saved: z.array(savedLessonSchema),
    today: z.date(),
  }),
  run: async ({ actor: { organizationId }, db: database, now }) => {
    const [courses, done, timeZone] = await Promise.all([
      listMyCourses(database).then((given) =>
        outlineCourses({ client: db, db: database, organizationId }, given),
      ),
      database.query.teamsWorks.findMany({
        where: { doneOn: { isNotNull: true }, kind: "training" },
      }),
      readTimeZone(database),
    ]);

    const today = getDateInTimeZone({ date: now, timeZone });

    const needs = await readNeeds({
      now,
      organizationId,
      works: courses.flatMap((course) => course?.work ?? []),
    });

    const given = courses.flatMap((course) => course?.work?.assignmentId ?? []);

    const assignments = await database.query.teamsAssignments.findMany({
      where: { id: { in: [...given] } },
    });

    const timeOf = new Map(assignments.map(({ atTime, id }) => [id, atTime]));

    const doneTrainings = new Set(done.map(({ trainingId }) => trainingId));

    const pictureOf = await readPictures(courses.map((course) => course?.training));

    const rows = courses
      .filter((course) => course !== null)
      .map((course) => {
        const { lessons, title, training, work } = course;
        const left = work ? listLeft(course) : lessons;
        const theirs = (work && needs.get(work.id)) ?? [];

        const isExcused = work !== null && isExcusedOn(today, work);
        const isAllDone = lessons.length > 0 && lessons.every(({ part }) => part?.doneAt);

        return {
          atTime: timeOf.get(work?.assignmentId ?? "") ?? null,
          dueOn: work && getTheirDay(work, { needs: theirs, today }),
          givenId: getGivenId(course),
          id: getGivenId(course),
          isDone: !work && (doneTrainings.has(training.id) || isAllDone),
          isExcused,
          isGiven: work !== null,
          isRequired: training.cardId !== null,
          lessons: left.length,
          minutes: countMinutes(left) + (theirs.includes("practice") ? PRACTICE_MINUTES : 0),
          picture: pictureOf(training),
          title,
          waitsFor: theirs[0] ?? null,
        };
      });

    return {
      given: rows.filter(({ isGiven }) => isGiven).toSorted(byDayThenLength),
      open: rows.filter(({ isGiven }) => !isGiven),
      saved: await listSavedLessons({ client: db, db: database, organizationId }),
      today,
    };
  },
});
