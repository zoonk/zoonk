import { type Filter, asc, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { byName } from "../people/_utils/by-name";
import { shownPersonSchema } from "../people/person-look-contract";

/** From the most. Leading is a mark on a team, beside the others. Everybody learns, so nobody is given that. */
export const GIVEN = ["owns", "runs", "writes", "leads"] as const;

const givenSchema = z.enum(GIVEN);

export type GivenRole = z.infer<typeof givenSchema>;
export type RoleRow = GivenRole | "learns";

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

const MOST_FACES = 4;
const MOST_PEOPLE = 200;

const HERE = {
  approvedAt: { isNotNull: true },
  leftOn: { isNull: true },
} satisfies Filter<"teamsPeople">;

function whereRole(role: GivenRole): Filter<"teamsPeople"> {
  return role === "leads" ? { ...HERE, groups: { leads: true } } : { ...HERE, role };
}

export const listRoles = defineTeamsRead({
  input: z.strictObject({}),
  name: "listRoles",
  needs: "runs",
  output: z.object({
    emailDomain: z
      .string()
      .nullable()
      .describe("Whoever has an email of it can ask to join. Null where the company has none"),
    roles: z.array(
      z.object({
        count: z.int().nonnegative(),
        people: z.array(shownPersonSchema).describe("The first ones, by name"),
        role: givenSchema,
      }),
    ),
  }),
  reach: "people",
  run: async ({ db }) => {
    const [company, roles] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
      Promise.all(
        GIVEN.map(async (role) => {
          const where = whereRole(role);

          const [count, first] = await Promise.all([
            db.$count(tables.teamsPeople, matching.teamsPeople(where)),
            db.query.teamsPeople.findMany({
              limit: MOST_FACES,
              orderBy: (row) => [asc(row.name), asc(row.id)],
              where,
            }),
          ]);

          return { count, first, role };
        }),
      ),
    ]);

    const lookOf = await db.findLooks(roles.flatMap(({ first }) => first.map(({ id }) => id)));

    return {
      emailDomain: company.emailDomain,
      roles: roles.map(({ count, first, role }) => ({
        count,
        people: first.map(({ id, name }) => ({ id, look: lookOf(id), name })),
        role,
      })),
    };
  },
  tool: false,
});

export const listRolePeople = defineTeamsRead({
  input: z.strictObject({ role: givenSchema }),
  name: "listRolePeople",
  needs: "runs",
  output: z.array(shownPersonSchema.extend({ teams: z.array(namedSchema) })),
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

    const lookOf = await db.findLooks(people.map(({ id }) => id));

    return people.map(({ groups, id, name }) => ({
      id,
      look: lookOf(id),
      name,
      teams: groups.map(({ group }) => group).toSorted(byName),
    }));
  },
  tool: false,
});
