import { type Filter, asc, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { BY_NAME, whoIsAfter } from "./_utils/after-person";
import { WORKS_THERE, findPeopleByName } from "./_utils/find-by-name";
import { readToday } from "./_utils/read-today";
import { personLookSchema } from "./person-look-contract";

const PAGE_SIZE = 50;
const MAX_SEARCH = 80;

const personSchema = z.object({
  firstDay: z.date().nullable(),
  groups: z.array(z.object({ id: uuidSchema(), leads: z.boolean(), name: z.string() })),
  hasCome: z.boolean(),
  id: uuidSchema(),
  look: personLookSchema,
  name: z.string(),
  role: z.enum(["learns", "writes", "runs", "owns"]),
});

const OWN_GROUPS = {
  orderBy: (row: Pick<typeof tables.teamsGroupPeople, "groupId" | "joinedOn">) => [
    asc(row.joinedOn),
    asc(row.groupId),
  ],
  with: { group: { columns: { id: true, name: true } } },
} as const;

export const listPeople = defineTeamsRead({
  input: z.strictObject({
    after: uuidSchema().optional(),
    groupId: uuidSchema().optional(),
    /** Only whoever has a place there today. Somebody waiting for the plan can't read anything yet. */
    isInside: z.literal(true).optional(),
    search: z.string().trim().max(MAX_SEARCH).optional(),
  }),
  name: "listPeople",
  needs: "leads",
  output: z.object({
    next: uuidSchema().nullable(),
    /** The day the company's own records start. */
    openedOn: z.date(),
    people: z.array(personSchema),
    today: z.date(),
    total: z.int().nonnegative(),
  }),
  reach: "people",
  run: async ({ db, now }, { after, groupId, isInside, search }) => {
    const named = search ? await findPeopleByName(db, search, { byEmail: true }) : null;

    const where = {
      ...WORKS_THERE,
      ...(groupId && { groups: { groupId } }),
      ...(isInside && { stays: { toDay: { isNull: true } } }),
      ...(named && { id: { in: named.map(({ id }) => id) } }),
    } satisfies Filter<"teamsPeople">;

    const next = await whoIsAfter(db, after);

    const [{ openedOn, today }, found, total] = await Promise.all([
      readToday(db, now),
      db.query.teamsPeople.findMany({
        limit: PAGE_SIZE + 1,
        orderBy: BY_NAME,
        where: { AND: [where, next] },
        with: { groups: OWN_GROUPS },
      }),
      db.$count(tables.teamsPeople, matching.teamsPeople(where)),
    ]);

    const people = found.slice(0, PAGE_SIZE);

    const lookOf = await db.findLooks(people.map(({ id }) => id));

    return {
      next: found.length > PAGE_SIZE ? (people.at(-1)?.id ?? null) : null,
      openedOn,
      people: people.map(({ firstDay, groups, id, name, role, userId }) => ({
        firstDay: firstDay && firstDay > today ? firstDay : null,
        groups: groups.map(({ group, leads: isLead }) => ({ ...group, leads: isLead })),
        hasCome: userId !== null,
        id,
        look: lookOf(id),
        name,
        role,
      })),
      today,
      total,
    };
  },
  tool: false,
});
