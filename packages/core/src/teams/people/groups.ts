import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { byName } from "./_utils/by-name";
import { personLookSchema } from "./person-look-contract";

const MAX_NAME = 80;

const nameSchema = z.string().trim().min(1).max(MAX_NAME);
const groupSchema = z.object({ id: uuidSchema(), name: z.string() });
const faceSchema = groupSchema.extend({ look: personLookSchema });

/** As many as a team shows overlapped. */
const FACES = 4;

export const listGroups = defineTeamsRead({
  input: z.strictObject({}),
  name: "listGroups",
  needs: "leads",
  output: z.array(
    groupSchema.extend({
      /** The first few, whoever leads it before the others. */
      faces: z.array(faceSchema),
      leads: z.array(groupSchema),
      people: z.int().nonnegative(),
    }),
  ),
  reach: "people",
  run: async ({ db }) => {
    const groups = await db.query.teamsGroups.findMany({
      with: {
        people: {
          where: { person: { leftOn: { isNull: true } } },
          with: { person: { columns: { id: true, name: true } } },
        },
      },
    });

    const teams = groups.toSorted(byName).map(({ id, name, people }) => {
      const sorted = people.toSorted((a, b) => byName(a.person, b.person));
      const leads = sorted.filter((own) => own.leads).map(({ person }) => person);
      const others = sorted.filter((own) => !own.leads).map(({ person }) => person);

      return {
        faces: [...leads, ...others].slice(0, FACES),
        id,
        leads,
        name,
        people: people.length,
      };
    });

    const lookOf = await db.findLooks(teams.flatMap(({ faces }) => faces.map(({ id }) => id)));

    return teams.map((team) => ({
      ...team,
      faces: team.faces.map((person) => ({ ...person, look: lookOf(person.id) })),
    }));
  },
  tool: false,
});

export const makeGroup = defineTeamsChange({
  input: z.strictObject({ name: nameSchema }),
  name: "makeGroup",
  needs: "runs",
  output: groupSchema,
  reach: "company",
  run: async ({ db }, { name }) => {
    const [made] = await db
      .insert(tables.teamsGroups)
      .values([{ name }])
      .onConflictDoNothing()
      .returning();

    if (!made) {
      return refuse("nameTaken");
    }

    return { aboutId: made.id, after: { name }, before: null, output: made };
  },
  tool: false,
});

export const renameGroup = defineTeamsChange({
  input: z.strictObject({ groupId: uuidSchema(), name: nameSchema }),
  name: "renameGroup",
  needs: "runs",
  output: groupSchema,
  reach: "company",
  run: async ({ db }, { groupId, name }) => {
    const [group, taken] = await Promise.all([
      db.query.teamsGroups.findFirst({ where: { id: groupId } }),
      db.query.teamsGroups.findFirst({ where: { id: { ne: groupId }, name } }),
    ]);

    if (!group) {
      return notThere();
    }

    if (taken) {
      return refuse("nameTaken");
    }

    await db.update(tables.teamsGroups).set({ name }).where(eq(tables.teamsGroups.id, groupId));

    return {
      aboutId: groupId,
      after: { name },
      before: { name: group.name },
      output: { id: groupId, name },
    };
  },
  tool: false,
});
