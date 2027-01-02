import { tables } from "@zoonk/db";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";
import { shownPersonSchema } from "../people/person-look-contract";
import { readPictures } from "../pictures/read-pictures";
import { readCoverage } from "../required/_utils/coverage";

const FACES = 3;

const goingSchema = z.object({
  done: z.int(),
  /** The nearest of whoever still has it. */
  dueOn: z.date().nullable(),
  id: uuidSchema(),
  isRequired: z.boolean(),
  people: z.int(),
  picture: lessonIconSchema.nullable(),
  started: z.int(),
  title: z.string(),
});

const monthSchema = z.object({
  faces: z.array(shownPersonSchema),
  id: uuidSchema(),
  people: z.int(),
  title: z.string(),
});

/** Whoever is in the middle of each, as far as this person reaches. */
async function readMonths(client: PeopleDb, today: Date): Promise<z.output<typeof monthSchema>[]> {
  const [paths, assignments] = await Promise.all([
    client.query.teamsPaths.findMany({ columns: { id: true, title: true } }),
    client.query.teamsAssignments.findMany({
      columns: { id: true, pathId: true },
      where: { pathId: { isNotNull: true } },
    }),
  ]);

  const works = await client.$groups(
    tables.teamsWorks,
    { by: ["assignmentId", "personId"] },
    matching.teamsWorks({
      assignmentId: { in: assignments.map(({ id }) => id) },
      dueOn: { gte: today },
      person: { leftOn: { isNull: true } },
      round: 1,
    }),
  );

  const people = await client.query.teamsPeople.findMany({
    columns: { id: true, name: true },
    where: { id: { in: works.map(({ personId }) => personId) } },
  });

  const pathOf = new Map(assignments.map(({ id, pathId }) => [id, pathId]));
  const worksOf = Map.groupBy(works, ({ assignmentId }) => pathOf.get(assignmentId));

  const months = paths.map(({ id, title }) => {
    const inIt = new Set(worksOf.get(id)?.map(({ personId }) => personId));
    const them = people.filter((person) => inIt.has(person.id)).toSorted(byName);
    return { faces: them.slice(0, FACES), id, people: them.length, title };
  });

  const lookOf = await client.findLooks(months.flatMap(({ faces }) => faces.map(({ id }) => id)));

  return months.map((month) => ({
    ...month,
    faces: month.faces.map((person) => ({ ...person, look: lookOf(person.id) })),
  }));
}

/** How each course and first month goes for whoever this person leads, counted as its own page counts it. */
export const listGoing = defineTeamsRead({
  input: z.strictObject({}),
  name: "listGoing",
  needs: "leads",
  output: z.object({
    courses: z.array(goingSchema),
    months: z.array(monthSchema),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db: client, now }) => {
    const [{ today }, trainings] = await Promise.all([
      readToday(client, now),
      client.query.teamsTrainings.findMany({ where: { state: "ready" } }),
    ]);

    const [coverage, months, pictureOf] = await Promise.all([
      readCoverage(client, { today, trainingIds: trainings.map(({ id }) => id) }),
      readMonths(client, today),
      readPictures(trainings),
    ]);

    return {
      courses: trainings.map((training) => {
        const { all, done, missing } = coverage(training.id);
        const waiting = missing.filter(({ excused }) => !excused);
        const days = waiting.flatMap(({ dueOn }) => dueOn?.getTime() ?? []);

        return {
          done,
          dueOn: days.length > 0 ? new Date(Math.min(...days)) : null,
          id: training.id,
          isRequired: training.cardId !== null,
          people: all,
          picture: pictureOf(training),
          started: waiting.filter(({ hasStarted }) => hasStarted).length,
          title: training.title,
        };
      }),
      months,
      today,
    };
  },
  tool: false,
});
