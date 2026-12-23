import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";

const MAX_NAME = 80;

const nameSchema = z.string().trim().min(1).max(MAX_NAME);
const groupSchema = z.object({ id: uuidSchema(), name: z.string() });

export const listGroups = defineTeamsRead({
  input: z.strictObject({}),
  name: "listGroups",
  needs: "leads",
  output: z.array(
    groupSchema.extend({ leads: z.array(groupSchema), people: z.int().nonnegative() }),
  ),
  reach: "people",
  run: async ({ db }) => {
    const groups = await db.teamsGroup.findMany({
      include: {
        people: { include: { person: { select: { id: true, leftOn: true, name: true } } } },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });

    return groups.map(({ id, name, people }) => {
      const here = people.filter(({ person }) => !person.leftOn);

      return {
        id,
        leads: here
          .filter(({ leads }) => leads)
          .map(({ person }) => person)
          .toSorted((a, b) => a.name.localeCompare(b.name)),
        name,
        people: here.length,
      };
    });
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
    const [made] = await db.teamsGroup.createManyAndReturn({
      data: [{ name }],
      skipDuplicates: true,
    });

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
      db.teamsGroup.findFirst({ where: { id: groupId } }),
      db.teamsGroup.findFirst({ where: { id: { not: groupId }, name } }),
    ]);

    if (!group) {
      return notThere();
    }

    if (taken) {
      return refuse("nameTaken");
    }

    await db.teamsGroup.updateMany({ data: { name }, where: { id: groupId } });

    return {
      aboutId: groupId,
      after: { name },
      before: { name: group.name },
      output: { id: groupId, name },
    };
  },
  tool: false,
});
