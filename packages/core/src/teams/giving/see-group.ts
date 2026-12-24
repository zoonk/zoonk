import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";

const FACES = 5;

const personSchema = z.object({ id: uuidSchema(), name: z.string() });

const givenSchema = z.object({
  dueInDays: z.int().nullable(),
  dueOn: z.date().nullable(),
  everyMonths: z.int().nullable(),
  /** Given to the whole company, so it isn't this team's to stop. */
  forEveryone: z.boolean(),
  id: uuidSchema(),
  isRequired: z.boolean(),
  kind: z.enum(["language", "meeting", "news", "situation", "task", "training"]),
  language: z.string().nullable(),
  title: z.string().nullable(),
  trainingId: uuidSchema().nullable(),
  whoeverJoins: z.boolean(),
});

/** A team: who's in it, who leads it and what whoever joins it gets. */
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
    /** The first months whoever joins gets, each a page of its own. */
    paths: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    people: z.int(),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }, { groupId }) => {
    const [group, assignments, paths, { today }] = await Promise.all([
      db.teamsGroup.findFirst({
        include: {
          people: {
            include: { person: { select: { id: true, leftOn: true, name: true } } },
            orderBy: [{ leads: "desc" }, { person: { name: "asc" } }, { personId: "asc" }],
          },
        },
        where: { id: groupId },
      }),
      db.teamsAssignment.findMany({
        include: {
          situation: { select: { title: true } },
          training: { select: { cardId: true, title: true } },
        },
        orderBy: [{ dueInDays: { nulls: "last", sort: "asc" } }, { createdAt: "asc" }],
        where: {
          OR: [{ forEveryone: true }, { targets: { some: { groupId } } }],
          kind: { not: "news" },
          pathId: null,
          stoppedAt: null,
        },
      }),
      db.teamsPath.findMany({
        orderBy: [{ title: "asc" }, { id: "asc" }],
        select: { id: true, title: true },
        where: {
          assignments: {
            some: {
              OR: [{ forEveryone: true }, { targets: { some: { groupId } } }],
              stoppedAt: null,
              whoeverJoins: true,
            },
          },
        },
      }),
      readToday(db, now),
    ]);

    if (!group) {
      return notThere();
    }

    const here = group.people.filter(({ person }) => !person.leftOn);
    const toPerson = ({ person: { id, name } }: (typeof here)[number]) => ({ id, name });

    return {
      faces: here.slice(0, FACES).map((member) => toPerson(member)),
      given: assignments.map(({ situation, training, words, ...assignment }) => ({
        ...assignment,
        isRequired: Boolean(training?.cardId),
        title: training?.title ?? situation?.title ?? words,
      })),
      id: group.id,
      leads: here.filter(({ leads }) => leads).map((member) => toPerson(member)),
      name: group.name,
      paths,
      people: here.length,
      today,
    };
  },
  tool: false,
});
