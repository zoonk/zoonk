import { type Filter, asc, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { byName } from "../people/_utils/by-name";

/** From the least. Leading is a mark on a team, beside the other four. */
const ROLE_ROWS = ["learns", "leads", "writes", "runs", "owns"] as const;

export type RoleRow = (typeof ROLE_ROWS)[number];

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

const MOST_FACES = 4;
const MOST_PEOPLE = 200;

const HERE = {
  approvedAt: { isNotNull: true },
  leftOn: { isNull: true },
} satisfies Filter<"teamsPeople">;

function whereRole(role: RoleRow): Filter<"teamsPeople"> {
  return role === "leads"
    ? { ...HERE, groups: { leads: true } }
    : { ...HERE, ...(role !== "learns" && { role }) };
}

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
          db.$count(tables.teamsPeople, matching.teamsPeople(where)),
          role === "learns"
            ? []
            : db.query.teamsPeople.findMany({
                limit: MOST_FACES,
                orderBy: (row) => [asc(row.name), asc(row.id)],
                where,
              }),
        ]);

        return { names: first.map(({ name }) => name), people, role };
      }),
    ),
  tool: false,
});

export const listRolePeople = defineTeamsRead({
  input: z.strictObject({ role: z.enum(ROLE_ROWS).exclude(["learns"]) }),
  name: "listRolePeople",
  needs: "runs",
  output: z.array(namedSchema.extend({ teams: z.array(namedSchema) })),
  reach: "people",
  run: async ({ db }, { role }) => {
    const people = await db.query.teamsPeople.findMany({
      limit: MOST_PEOPLE,
      orderBy: (row) => [asc(row.name), asc(row.id)],
      where: whereRole(role),
      with: {
        groups: {
          ...(role === "leads" && { where: { leads: true } }),
          with: { group: { columns: { id: true, name: true } } },
        },
      },
    });

    return people.map(({ groups, id, name }) => ({
      id,
      name,
      teams: groups.map(({ group }) => group).toSorted(byName),
    }));
  },
  tool: false,
});
