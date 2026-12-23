import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { addMonths } from "../work/_utils/days";
import { toState, workStateSchema } from "./_utils/work-state";

const monthSchema = z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/u);

const BY_PERSON = [
  { person: { name: "asc" as const } },
  { personId: "asc" as const },
  { doneOn: "asc" as const },
  { id: "asc" as const },
];

const whoSchema = { name: z.string(), number: z.string().nullable(), personId: uuidSchema() };

/** Who, what and when, in one table: every round of everything given to whoever works there. */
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
    const [works, groups] = await Promise.all([
      db.teamsWork.findMany({
        include: {
          assignment: { select: { language: true, words: true } },
          person: { select: { id: true, name: true, number: true } },
          situation: { select: { title: true } },
          training: { select: { title: true } },
        },
        orderBy: BY_PERSON,
        where: { person: { leftOn: null } },
      }),
      db.teamsGroup.findMany({ include: { people: { select: { personId: true } } } }),
    ]);

    const teamsOf = Map.groupBy(
      groups.flatMap(({ name, people }) => people.map(({ personId }) => ({ name, personId }))),
      ({ personId }) => personId,
    );

    return works.map(({ assignment, person, situation, training, ...work }) => ({
      doneOn: work.doneOn,
      dueOn: work.dueOn,
      groups: (teamsOf.get(person.id) ?? []).map(({ name }) => name).toSorted(),
      name: person.name,
      number: person.number,
      passed: work.result,
      personId: person.id,
      startedOn: work.startedOn,
      state: toState([work]),
      title: training?.title ?? situation?.title ?? assignment.words ?? assignment.language,
    }));
  },
  tool: false,
});

/**
 * What goes on the timesheet: the planned minutes of everything with a date somebody finished that month, the
 * same for everybody who finishes. Never how long anybody took.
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

    const works = await db.teamsWork.findMany({
      include: {
        person: { select: { id: true, name: true, number: true } },
        situation: { select: { title: true } },
        training: { select: { title: true } },
      },
      orderBy: BY_PERSON,
      where: {
        doneOn: { gte: from, lt: addMonths(from, 1) },
        dueOn: { not: null },
        plannedMinutes: { gt: 0 },
      },
    });

    return works.flatMap(({ doneOn, person, plannedMinutes, situation, training }) =>
      doneOn && plannedMinutes
        ? [
            {
              doneOn,
              minutes: plannedMinutes,
              name: person.name,
              number: person.number,
              personId: person.id,
              title: training?.title ?? situation?.title ?? null,
            },
          ]
        : [],
    );
  },
  tool: false,
});
