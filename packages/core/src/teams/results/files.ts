import "server-only";
import { type TeamsWork } from "@zoonk/db";
import { addMonths } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { byName } from "../people/_utils/by-name";
import { toState, workStateSchema } from "./_utils/work-state";

const monthSchema = z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/u);

const whoSchema = { name: z.string(), number: z.string().nullable(), personId: uuidSchema() };

function byId<Item extends { id: string }>(items: readonly Item[]): Map<string, Item> {
  return new Map(items.map((item) => [item.id, item]));
}

/**
 * Each table is read once and whole. A join by id would send one parameter for each row, and a company of
 * five thousand has more rows than a query takes.
 */
async function readNamed(db: PeopleDb) {
  const [people, assignments, situations, trainings] = await Promise.all([
    db.query.teamsPeople.findMany({ columns: { id: true, name: true, number: true } }),
    db.query.teamsAssignments.findMany({ columns: { id: true, language: true, words: true } }),
    db.query.teamsSituations.findMany({ columns: { id: true, title: true } }),
    db.query.teamsTrainings.findMany({ columns: { id: true, title: true } }),
  ]);

  const person = byId(people);
  const assignment = byId(assignments);
  const title = byId([...situations, ...trainings]);

  const nameOf = ({ personId }: TeamsWork) => person.get(personId)?.name ?? "";

  return {
    inOrder: (works: readonly TeamsWork[]) =>
      works.toSorted(
        (a, b) =>
          nameOf(a).localeCompare(nameOf(b)) ||
          a.personId.localeCompare(b.personId) ||
          Number(a.doneOn ?? Infinity) - Number(b.doneOn ?? Infinity) ||
          a.id.localeCompare(b.id),
      ),
    personOf: ({ personId }: Pick<TeamsWork, "personId">) => person.get(personId),
    titleOf: ({
      assignmentId,
      situationId,
      trainingId,
    }: Pick<TeamsWork, "assignmentId" | "situationId" | "trainingId">) => {
      const given = assignment.get(assignmentId);

      return (
        title.get(trainingId ?? situationId ?? "")?.title ?? given?.words ?? given?.language ?? null
      );
    },
  };
}

export const listEverythingGiven = defineTeamsRead({
  input: z.strictObject({}),
  name: "listEverythingGiven",
  needs: "leads",
  output: z.array(
    z.object({
      ...whoSchema,
      doneOn: z.date().nullable(),
      dueOn: z.date().nullable(),
      groups: z.array(z.string()),
      passed: z.enum(["notYet", "passed"]).nullable(),
      startedOn: z.date().nullable(),
      state: workStateSchema,
      title: z.string().nullable(),
    }),
  ),
  reach: "people",
  run: async ({ db }) => {
    const [works, named, groups] = await Promise.all([
      db.query.teamsWorks.findMany({ where: { person: { leftOn: { isNull: true } } } }),
      readNamed(db),
      db.query.teamsGroups.findMany({ with: { people: { columns: { personId: true } } } }),
    ]);

    const teamsOf = Map.groupBy(
      groups.flatMap(({ name, people }) => people.map(({ personId }) => ({ name, personId }))),
      ({ personId }) => personId,
    );

    return named.inOrder(works).flatMap((work) => {
      const person = named.personOf(work);

      return person
        ? [
            {
              doneOn: work.doneOn,
              dueOn: work.dueOn,
              groups: (teamsOf.get(person.id) ?? []).toSorted(byName).map(({ name }) => name),
              name: person.name,
              number: person.number,
              passed: work.result,
              personId: person.id,
              startedOn: work.startedOn,
              state: toState([work]),
              title: named.titleOf(work),
            },
          ]
        : [];
    });
  },
  tool: false,
});

/**
 * What goes on the timesheet: the planned minutes of everything with a date we heard was finished that month, the
 * same for everybody who finishes. Never how long anybody took. A paper that comes in after its month was paid is
 * paid in this one, and correcting a day never pays twice.
 */
export const listPaidMinutes = defineTeamsRead({
  input: z.strictObject({ month: monthSchema }),
  name: "listPaidMinutes",
  needs: "runs",
  output: z.array(
    z.object({ ...whoSchema, doneOn: z.date(), minutes: z.int(), title: z.string().nullable() }),
  ),
  reach: "people",
  run: async ({ db }, { month }) => {
    const from = new Date(`${month}-01`);

    const [works, named] = await Promise.all([
      db.query.teamsWorks.findMany({
        where: {
          dueOn: { isNotNull: true },
          plannedMinutes: { gt: 0 },
          recordedOn: { gte: from, lt: addMonths(from, 1) },
        },
      }),
      readNamed(db),
    ]);

    return named.inOrder(works).flatMap((work) => {
      const { doneOn, plannedMinutes } = work;
      const person = named.personOf(work);

      return doneOn && plannedMinutes && person
        ? [
            {
              doneOn,
              minutes: plannedMinutes,
              name: person.name,
              number: person.number,
              personId: person.id,
              title: named.titleOf(work),
            },
          ]
        : [];
    });
  },
  tool: false,
});
