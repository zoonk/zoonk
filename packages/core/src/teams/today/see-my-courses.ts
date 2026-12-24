import "server-only";
import { prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { countMinutes, openCourse } from "../lessons/given";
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

    const [works, trainings, timeZone] = await Promise.all([
      readOpenWork(db, { ...actor, now }),
      db.teamsTraining.findMany({
        orderBy: [{ title: "asc" }, { id: "asc" }],
        where: { isOpen: true, state: "ready" },
      }),
      readTimeZone(db),
    ]);

    const given = works.filter(({ kind }) => kind === "training");
    const openWorks = await db.teamsWork.findMany({ where: { kind: "training" } });

    const givenTrainings = new Set(
      openWorks.filter(({ doneOn }) => !doneOn).map(({ trainingId }) => trainingId),
    );

    const doneTrainings = new Set(
      openWorks.filter(({ doneOn }) => doneOn).map(({ trainingId }) => trainingId),
    );

    const courses = await Promise.all(
      trainings
        .filter(({ id }) => !givenTrainings.has(id))
        .map((training) =>
          openCourse({ client: prisma, db, organizationId }, { training, work: null }),
        ),
    );

    return {
      given: given.map(({ dueOn, id, isRequired, lessons, minutes, title }) => ({
        dueOn,
        givenId: id,
        isDone: false,
        isRequired,
        lessons: lessons ? lessons.total - lessons.done : 0,
        minutes: minutes ?? 0,
        title: title ?? "",
      })),
      open: courses.flatMap((course) =>
        course
          ? [
              {
                dueOn: null,
                givenId: course.training.id,
                isDone:
                  doneTrainings.has(course.training.id) ||
                  (course.lessons.length > 0 && course.lessons.every(({ part }) => part?.doneAt)),
                isRequired: course.training.cardId !== null,
                lessons: course.lessons.length,
                minutes: countMinutes(course.lessons),
                title: course.training.title,
              },
            ]
          : [],
      ),
      today: getDateInTimeZone({ date: now, timeZone }),
    };
  },
});
