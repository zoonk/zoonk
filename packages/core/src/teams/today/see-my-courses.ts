import "server-only";
import { prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { type Given, countMinutes, openCourse } from "../lessons/given";
import { readTimeZone } from "../lessons/returns";
import { readOpenWork } from "./see-today";

const courseSchema = z.object({
  dueOn: z.date().nullable(),
  givenId: uuidSchema(),
  isDone: z.boolean(),
  isRequired: z.boolean(),
  /** What was given counts what's left of it, and what's open all of it. */
  lessons: z.int(),
  minutes: z.int(),
  title: z.string(),
});

export type MyCourse = z.output<typeof courseSchema>;

/**
 * Every course on somebody's list: what they were given and didn't finish, by its day, then the company's open ones
 * by title. One nobody can open yet is on it too, until `openCourse` says so.
 */
export async function listMyCourses(db: OwnDb): Promise<Given[]> {
  const works = await db.teamsWork.findMany({
    orderBy: [{ dueOn: "asc" }, { id: "asc" }],
    where: { doneOn: null, kind: "training" },
  });

  const givenIds = new Set(works.flatMap(({ trainingId }) => trainingId ?? []));

  const trainings = await db.teamsTraining.findMany({
    orderBy: [{ title: "asc" }, { id: "asc" }],
    where: { OR: [{ isOpen: true, state: "ready" }, { id: { in: [...givenIds] } }] },
  });

  return [
    ...works.flatMap((work) => {
      const training = trainings.find(({ id }) => id === work.trainingId);
      return training ? [{ training, work }] : [];
    }),
    ...trainings
      .filter(({ id }) => !givenIds.has(id))
      .map((training) => ({ training, work: null })),
  ];
}

/** What somebody gave them, and what the company leaves open to everybody, whose taking it isn't told. */
export const seeMyCourses = defineOwnRead({
  input: z.strictObject({}),
  name: "seeMyCourses",
  output: z.object({
    given: z.array(courseSchema),
    open: z.array(courseSchema),
    /** Their day, where they are. */
    today: z.date(),
  }),
  run: async ({ actor, db, now }) => {
    const { organizationId } = actor;

    const [works, courses, done, timeZone] = await Promise.all([
      readOpenWork(db, { ...actor, now }),
      listMyCourses(db),
      db.teamsWork.findMany({ where: { doneOn: { not: null }, kind: "training" } }),
      readTimeZone(db),
    ]);

    const open = await Promise.all(
      courses
        .filter(({ work }) => work === null)
        .map((course) => openCourse({ client: prisma, db, organizationId }, course)),
    );

    const doneTrainings = new Set(done.map(({ trainingId }) => trainingId));

    return {
      given: works
        .filter(({ kind }) => kind === "training")
        .map(({ dueOn, id, isRequired, lessons, minutes, title }) => ({
          dueOn,
          givenId: id,
          isDone: false,
          isRequired,
          lessons: lessons ? lessons.total - lessons.done : 0,
          minutes: minutes ?? 0,
          title: title ?? "",
        })),
      open: open
        .filter((course) => course !== null)
        .map(({ lessons, training }) => ({
          dueOn: null,
          givenId: training.id,
          isDone:
            doneTrainings.has(training.id) ||
            (lessons.length > 0 && lessons.every(({ part }) => part?.doneAt)),
          isRequired: training.cardId !== null,
          lessons: lessons.length,
          minutes: countMinutes(lessons),
          title: training.title,
        })),
      today: getDateInTimeZone({ date: now, timeZone }),
    };
  },
});
