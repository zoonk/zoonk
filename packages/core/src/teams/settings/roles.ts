import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { byName } from "../people/_utils/by-name";

/** The five things somebody can be, from the least. Leading is a mark on a team, beside the other four. */
const ROLE_ROWS = ["learns", "leads", "writes", "runs", "owns"] as const;

export type RoleRow = (typeof ROLE_ROWS)[number];

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

const MOST_FACES = 4;
const MOST_PEOPLE = 200;

const HERE = { approvedAt: { not: null }, leftOn: null };

function whereRole(role: RoleRow) {
  return role === "leads"
    ? { ...HERE, groups: { some: { leads: true } } }
    : { ...HERE, ...(role !== "learns" && { role }) };
}

/** How many people are each, and the first few. Everybody learns. */
export const listRoles = defineTeamsRead({
  input: z.strictObject({}),
  name: "listRoles",
  needs: "runs",
  output: z.array(
    z.object({
      names: z.array(z.string()),
      people: z.int().nonnegative(),
      role: z.enum(ROLE_ROWS),
    }),
  ),
  reach: "people",
  run: ({ db }) =>
    Promise.all(
      ROLE_ROWS.map(async (role) => {
        const where = whereRole(role);

        const [people, first] = await Promise.all([
          db.teamsPerson.count({ where }),
          role === "learns"
            ? []
            : db.teamsPerson.findMany({
                orderBy: [{ name: "asc" }, { id: "asc" }],
                take: MOST_FACES,
                where,
              }),
        ]);

        return { names: first.map(({ name }) => name), people, role };
      }),
    ),
  tool: false,
});

/** Who has one of them. */
export const listRolePeople = defineTeamsRead({
  input: z.strictObject({ role: z.enum(ROLE_ROWS).exclude(["learns"]) }),
  name: "listRolePeople",
  needs: "runs",
  output: z.array(namedSchema.extend({ teams: z.array(namedSchema) })),
  reach: "people",
  run: async ({ db }, { role }) => {
    const people = await db.teamsPerson.findMany({
      include: {
        groups: {
          include: { group: { select: { id: true, name: true } } },
          ...(role === "leads" && { where: { leads: true } }),
        },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: MOST_PEOPLE,
      where: whereRole(role),
    });

    return people.map(({ groups, id, name }) => ({
      id,
      name,
      teams: groups.map(({ group }) => group).toSorted(byName),
    }));
  },
  tool: false,
});
