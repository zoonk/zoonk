import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";

const PAGE_SIZE = 50;
const MAX_SEARCH = 80;

const personSchema = z.object({
  groups: z.array(z.object({ id: uuidSchema(), leads: z.boolean(), name: z.string() })),
  id: uuidSchema(),
  name: z.string(),
  role: z.enum(["learns", "writes", "runs", "owns"]),
  /** What's open for them, whoever gave it. */
  toGo: z.int().nonnegative(),
});

/** Everybody on the list this person reaches, those still to join included, by name. */
export const listPeople = defineTeamsRead({
  input: z.strictObject({
    after: uuidSchema().optional(),
    groupId: uuidSchema().optional(),
    search: z.string().trim().max(MAX_SEARCH).optional(),
  }),
  name: "listPeople",
  needs: "leads",
  output: z.object({ next: uuidSchema().nullable(), people: z.array(personSchema) }),
  reach: "people",
  run: async ({ db }, { after, groupId, search }) => {
    const found = await db.teamsPerson.findMany({
      include: {
        _count: { select: { works: { where: { doneOn: null } } } },
        groups: { include: { group: { select: { id: true, name: true } } } },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: PAGE_SIZE + 1,
      where: {
        leftOn: null,
        ...(groupId && { groups: { some: { groupId } } }),
        ...(search && { name: { contains: search, mode: "insensitive" } }),
      },
      ...(after && { cursor: { id: after }, skip: 1 }),
    });

    const people = found.slice(0, PAGE_SIZE);

    return {
      next: found.length > PAGE_SIZE ? (people.at(-1)?.id ?? null) : null,
      people: people.map(({ _count, groups, id, name, role }) => ({
        groups: groups.map(({ group, leads }) => ({ ...group, leads })),
        id,
        name,
        role,
        toGo: _count.works,
      })),
    };
  },
  tool: false,
});
