import { type Filter, asc, tables } from "@zoonk/db";
import { daysBetween } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { shownPersonSchema } from "../people/person-look-contract";
import { PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { readCoverage } from "../required/_utils/coverage";
import { notExcusedOn } from "../work/_utils/not-excused";
import { countLearners } from "./_utils/count-learners";

const DAYS_SHOWN = 4;
/** Of fewer people, a number could say who. */
const LEAST_PEOPLE = 5;
const STARTS_WITHIN_DAYS = 30;
/** Of courses and people who start, on one day. */
const MOST_A_DAY = 3;

const courseSchema = z.object({
  done: z.int(),
  id: uuidSchema(),
  isRequired: z.boolean(),
  people: z.int(),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
  underWay: z.int(),
});

type Course = z.output<typeof courseSchema>;

const openOn = (today: Date) =>
  ({
    doneOn: { isNull: true },
    person: { leftOn: { isNull: true }, ...hereOn(today) },
    trainingId: { isNotNull: true },
    ...notExcusedOn(today),
  }) satisfies Filter<"teamsWorks">;

/** The next day of each course somebody still has, and the ones whose day passed, the latest first. */
async function readDays(db: PeopleDb, today: Date) {
  const open = matching.teamsWorks({ ...openOn(today), dueOn: { gte: today } });
  const late = matching.teamsWorks({ ...openOn(today), dueOn: { lt: today } });

  const [ahead, passed] = await Promise.all([
    db.$groups(tables.teamsWorks, { by: ["dueOn", "trainingId"] }, open),
    db.$groups(tables.teamsWorks, { by: ["trainingId"], max: "dueOn" }, late),
  ]);

  const nextOf = new Map<string, Date>();

  for (const { dueOn, trainingId } of ahead) {
    if (dueOn && trainingId && !nextOf.has(trainingId)) {
      nextOf.set(trainingId, dueOn);
    }
  }

  return {
    nextOf,
    passedIds: passed
      .toSorted((a, b) => Number(b.max) - Number(a.max))
      .flatMap(({ trainingId }) => trainingId ?? []),
  };
}

/** The same numbers as on each course's own page. */
async function readCourses(
  db: PeopleDb,
  { ids, today }: { ids: readonly string[]; today: Date },
): Promise<Map<string, Course>> {
  if (ids.length === 0) {
    return new Map();
  }

  const [trainings, coverage] = await Promise.all([
    db.query.teamsTrainings.findMany({
      columns: { ...PICTURED_TRAINING, id: true, title: true },
      orderBy: (row) => [asc(row.title), asc(row.id)],
      where: { id: { in: [...ids] }, state: { ne: "retired" } },
    }),
    readCoverage(db, { today, trainingIds: [...ids] }),
  ]);

  const pictureOf = await readPictures(trainings);

  return new Map(
    trainings.map((training) => {
      const { all, done, missing } = coverage(training.id);

      return [
        training.id,
        {
          done,
          id: training.id,
          isRequired: training.cardId !== null,
          people: all,
          picture: pictureOf(training),
          title: training.title,
          underWay: missing.filter(({ excused, hasStarted }) => hasStarted && !excused).length,
        },
      ] as const;
    }),
  );
}

export const seeDaysAhead = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeDaysAhead",
  needs: "runs",
  output: z.object({
    /** The next ones that hold something, today left out. */
    days: z.array(
      z.object({
        courses: z.array(courseSchema),
        day: z.date(),
        /** What the day holds beyond these. */
        more: z.int(),
        starts: z.array(shownPersonSchema),
      }),
    ),
    /** How many learned something in the last seven days. Null for fewer than five people. */
    learned: z.object({ count: z.int(), people: z.int() }).nullable(),
    /** For today, or for a day that passed while somebody still has it. */
    now: z.object({ courses: z.array(courseSchema), more: z.int() }),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const { today } = await readToday(db, now);

    const [{ nextOf, passedIds }, starting, [count = 0], people] = await Promise.all([
      readDays(db, today),
      db.query.teamsPeople.findMany({
        columns: { firstDay: true, id: true, name: true },
        orderBy: (row) => [asc(row.firstDay), asc(row.name)],
        where: {
          approvedAt: { isNotNull: true },
          firstDay: { gt: today },
          leftOn: { isNull: true },
        },
      }),
      countLearners(db, { periodDays: DAYS_PER_WEEK, periods: 1, today }),
      db.countThere(),
    ]);

    const soon = starting.filter(
      ({ firstDay }) => firstDay && daysBetween(today, firstDay) <= STARTS_WITHIN_DAYS,
    );

    const todayIds = [...nextOf].flatMap(([id, day]) =>
      Number(day) === Number(today) ? [id] : [],
    );

    const nowIds = [...new Set([...todayIds, ...passedIds])];
    const isNow = new Set(nowIds);
    const ahead = [...nextOf].filter(([id]) => !isNow.has(id));

    const days = [
      ...new Set([
        ...ahead.map(([, day]) => day.getTime()),
        ...soon.flatMap(({ firstDay }) => firstDay?.getTime() ?? []),
      ]),
    ]
      .toSorted((a, b) => a - b)
      .slice(0, DAYS_SHOWN)
      .map((time) => {
        const ids = ahead.flatMap(([id, day]) => (day.getTime() === time ? [id] : []));
        const starts = soon.filter(({ firstDay }) => firstDay?.getTime() === time);
        const shownIds = ids.slice(0, MOST_A_DAY);

        return {
          day: new Date(time),
          ids: shownIds,
          more: Math.max(0, ids.length + starts.length - MOST_A_DAY),
          starts: starts
            .slice(0, MOST_A_DAY - shownIds.length)
            .map(({ id, name }) => ({ id, name })),
        };
      });

    const shownNow = nowIds.slice(0, MOST_A_DAY);

    const [courses, lookOf] = await Promise.all([
      readCourses(db, { ids: [...shownNow, ...days.flatMap(({ ids }) => ids)], today }),
      db.findLooks(days.flatMap(({ starts }) => starts.map(({ id }) => id))),
    ]);

    const listCourses = (ids: readonly string[]) => ids.flatMap((id) => courses.get(id) ?? []);

    return {
      days: days.map(({ ids, starts, ...day }) => ({
        ...day,
        courses: listCourses(ids),
        starts: starts.map((person) => ({ ...person, look: lookOf(person.id) })),
      })),
      learned: people >= LEAST_PEOPLE && count > 0 ? { count, people } : null,
      now: { courses: listCourses(shownNow), more: nowIds.length - shownNow.length },
      today,
    };
  },
  tool: false,
});
