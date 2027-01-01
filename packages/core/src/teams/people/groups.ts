import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { notThere, refuse } from "../access/teams-answer";
import { byName } from "./_utils/by-name";
import { WORKS_THERE } from "./_utils/find-by-name";
import { personLookSchema } from "./person-look-contract";

const MAX_NAME = 80;
const FACES = 4;

const nameSchema = z.string().trim().min(1).max(MAX_NAME);
const groupSchema = z.object({ id: uuidSchema(), name: z.string() });
const faceSchema = groupSchema.extend({ look: personLookSchema });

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
    const [groups, counts, leads] = await Promise.all([
      db.query.teamsGroups.findMany({
        with: {
          people: {
            limit: FACES,
            // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
            orderBy: { leads: "desc", person: { name: "asc" }, personId: "asc" },
            where: { person: WORKS_THERE },
            with: { person: { columns: { id: true, name: true } } },
          },
        },
      }),
      db.$groups(
        tables.teamsGroupPeople,
        { by: ["groupId"] },
        matching.teamsGroupPeople({ person: WORKS_THERE }),
      ),
      db.query.teamsGroupPeople.findMany({
        columns: { groupId: true },
        where: { leads: true, person: WORKS_THERE },
        with: { person: { columns: { id: true, name: true } } },
      }),
    ]);

    const countOf = new Map(counts.map(({ count, groupId }) => [groupId, count]));

    const lookOf = await db.findLooks(
      groups.flatMap(({ people }) => people.map(({ personId }) => personId)),
    );

    return groups.toSorted(byName).map(({ id, name, people }) => ({
      faces: people.map(({ person }) => ({ ...person, look: lookOf(person.id) })),
      id,
      leads: leads
        .filter(({ groupId }) => groupId === id)
        .map(({ person }) => person)
        .toSorted(byName),
      name,
      people: countOf.get(id) ?? 0,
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
