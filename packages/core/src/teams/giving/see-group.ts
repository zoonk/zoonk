import { asc } from "@zoonk/db";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";
import { personLookSchema } from "../people/person-look-contract";

const FACES = 5;

const personSchema = z.object({ id: uuidSchema(), look: personLookSchema, name: z.string() });

const givenSchema = z.object({
  dueInDays: z.int().nullable(),
  dueInMonths: z.int().nullable(),
  dueOn: z.date().nullable(),
  everyMonths: z.int().nullable(),
  forEveryone: z.boolean(),
  id: uuidSchema(),
  isRequired: z.boolean(),
  kind: z.enum(["language", "meeting", "news", "situation", "task", "training"]),
  language: z.string().nullable(),
  title: z.string().nullable(),
  trainingId: uuidSchema().nullable(),
  whoeverJoins: z.boolean(),
});

export const seeGroup = defineTeamsRead({
  input: z.strictObject({ groupId: uuidSchema() }),
  name: "seeGroup",
  needs: "leads",
  output: z.object({
    faces: z.array(personSchema),
    given: z.array(givenSchema),
    id: uuidSchema(),
    leads: z.array(personSchema),
    name: z.string(),
    paths: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    people: z.int(),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }, { groupId }) => {
    const [group, assignments, paths, { today }] = await Promise.all([
      db.query.teamsGroups.findFirst({
        where: { id: groupId },
        with: {
          people: {
            // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
            orderBy: { leads: "desc", person: { name: "asc" }, personId: "asc" },
            where: { person: { leftOn: { isNull: true } } },
            with: { person: { columns: { id: true, name: true } } },
          },
        },
      }),
      db.query.teamsAssignments.findMany({
        orderBy: (row) => [
          asc(row.dueInDays),
          asc(row.dueInMonths),
          asc(row.createdAt),
          asc(row.id),
        ],
        where: {
          OR: [{ forEveryone: true }, { targets: { groupId } }],
          kind: { ne: "news" },
          pathId: { isNull: true },
          stoppedAt: { isNull: true },
        },
        with: {
          situation: { columns: { title: true } },
          training: { columns: { cardId: true, title: true } },
        },
      }),
      db.query.teamsPaths.findMany({
        columns: { id: true, title: true },
        orderBy: (row) => [asc(row.title), asc(row.id)],
        where: {
          assignments: {
            OR: [{ forEveryone: true }, { targets: { groupId } }],
            stoppedAt: { isNull: true },
            whoeverJoins: true,
          },
        },
      }),
      readToday(db, now),
    ]);

    if (!group) {
      return notThere();
    }

    const { people } = group;
    const shown = people.filter(({ leads }, index) => leads || index < FACES);
    const lookOf = await db.findLooks(shown.map(({ personId }) => personId));

    const toShown = ({ person }: (typeof people)[number]) => ({
      ...person,
      look: lookOf(person.id),
    });

    return {
      faces: people.slice(0, FACES).map((own) => toShown(own)),
      given: assignments.map(({ situation, training, words, ...assignment }) => ({
        ...assignment,
        isRequired: Boolean(training?.cardId),
        title: training?.title ?? situation?.title ?? words,
      })),
      id: group.id,
      leads: people.filter(({ leads }) => leads).map((own) => toShown(own)),
      name: group.name,
      paths,
      people: people.length,
      today,
    };
  },
  tool: false,
});
