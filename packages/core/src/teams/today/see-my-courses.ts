import "server-only";
import { prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { type TeamsActor } from "../access/teams-actor";
import { type OpenedCourse, countMinutes, openCourse } from "../lessons/given";
import { readTimeZone } from "../lessons/returns";
import { type TodayItem, readOpenWork } from "./see-today";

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

type Titled = { title: string };

/** Which of the courses on their list to open. It only ever leaves some out. */
type PickCourses = <Course extends Titled>(courses: readonly Course[]) => readonly Course[];

const EVERY: PickCourses = (courses) => courses;

/** Every course on somebody's list: the work they were given and didn't finish, and the company's open ones. */
export async function readMyCourses(
  { actor, db, now }: { actor: TeamsActor; db: OwnDb; now: Date },
  pick: PickCourses = EVERY,
): Promise<{ given: (Titled & TodayItem)[]; open: OpenedCourse[] }> {
  const { organizationId } = actor;

  const [works, trainings] = await Promise.all([
    readOpenWork(db, { ...actor, now }),
    db.teamsTraining.findMany({
      orderBy: [{ title: "asc" }, { id: "asc" }],
      where: { isOpen: true, state: "ready" },
    }),
  ]);

  const given = works.filter(({ kind }) => kind === "training");

  const inWork = await db.teamsWork.findMany({ where: { doneOn: null, kind: "training" } });
  const givenTrainings = new Set(inWork.map(({ trainingId }) => trainingId));

  const open = await Promise.all(
    pick(trainings.filter(({ id }) => !givenTrainings.has(id))).map((training) =>
      openCourse({ client: prisma, db, organizationId }, { training, work: null }),
    ),
  );

  return {
    given: [...pick(given.map((course) => ({ ...course, title: course.title ?? "" })))],
    open: open.filter((course) => course !== null),
  };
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
    const [{ given, open }, done, timeZone] = await Promise.all([
      readMyCourses({ actor, db, now }),
      db.teamsWork.findMany({ where: { doneOn: { not: null }, kind: "training" } }),
      readTimeZone(db),
    ]);

    const doneTrainings = new Set(done.map(({ trainingId }) => trainingId));

    return {
      given: given.map(({ dueOn, id, isRequired, lessons, minutes, title }) => ({
        dueOn,
        givenId: id,
        isDone: false,
        isRequired,
        lessons: lessons ? lessons.total - lessons.done : 0,
        minutes: minutes ?? 0,
        title,
      })),
      open: open.map(({ lessons, training }) => ({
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
