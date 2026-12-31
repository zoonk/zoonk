import { type Filter, asc, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { isOnMonthAlone } from "../path/_utils/in-a-month";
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
  hasEmail: z.boolean(),
  id: uuidSchema(),
  lead: z.string().nullable(),
  look: personLookSchema,
  name: z.string(),
  role: z.enum(["learns", "writes", "runs", "owns"]),
  /** As many as their own page lists. */
  toGo: z.int().nonnegative(),
});

const OWN_GROUPS = {
  orderBy: (row: Pick<typeof tables.teamsGroupPeople, "groupId" | "joinedOn">) => [
    asc(row.joinedOn),
    asc(row.groupId),
  ],
  with: { group: { columns: { id: true, name: true } } },
} as const;

function findGroupLeads(db: PeopleDb, groupIds: readonly string[]) {
  return db.query.teamsGroupPeople.findMany({
    orderBy: (row) => [asc(row.joinedOn), asc(row.personId)],
    where: { groupId: { in: [...groupIds] }, leads: true, person: { leftOn: { isNull: true } } },
    with: { person: { columns: { id: true, name: true } } },
  });
}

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
    people: z.array(personSchema),
    total: z.int().nonnegative(),
  }),
  reach: "people",
  run: async ({ db, now }, { after, groupId, isInside, search }) => {
    const named = search ? await findPeopleByName(db, search) : null;

    const where = {
      ...WORKS_THERE,
      ...(groupId && { groups: { groupId } }),
      ...(isInside && { stays: { toDay: { isNull: true } } }),
      ...(named && { id: { in: named.map(({ id }) => id) } }),
    } satisfies Filter<"teamsPeople">;

    const next = await whoIsAfter(db, after);

    const [found, total] = await Promise.all([
      db.query.teamsPeople.findMany({
        limit: PAGE_SIZE + 1,
        orderBy: BY_NAME,
        where: { AND: [where, next] },
        with: {
          groups: OWN_GROUPS,
          works: {
            columns: { kind: true, round: true },
            where: { doneOn: { isNull: true } },
            with: { assignment: { columns: { pathId: true } } },
          },
        },
      }),
      db.$count(tables.teamsPeople, matching.teamsPeople(where)),
    ]);

    const people = found.slice(0, PAGE_SIZE);

    const [leads, lookOf] = await Promise.all([
      findGroupLeads(db, [
        ...new Set(people.flatMap(({ groups }) => groups.map((own) => own.groupId))),
      ]),
      db.findLooks(people.map(({ id }) => id)),
    ]);

    const findLead = (id: string, groups: readonly { groupId: string }[]) =>
      leads.find(
        (lead) => lead.personId !== id && groups.some((own) => own.groupId === lead.groupId),
      )?.person.name ?? null;

    const { today } = await readToday(db, now);

    return {
      next: found.length > PAGE_SIZE ? (people.at(-1)?.id ?? null) : null,
      people: people.map(({ email, firstDay, groups, id, name, role, userId, works }) => ({
        firstDay: firstDay && firstDay > today ? firstDay : null,
        groups: groups.map(({ group, leads: isLead }) => ({ ...group, leads: isLead })),
        hasCome: userId !== null,
        hasEmail: email !== null,
        id,
        lead: findLead(id, groups),
        look: lookOf(id),
        name,
        role,
        toGo: works.filter((work) => !isOnMonthAlone(work)).length,
      })),
      total,
    };
  },
  tool: false,
});
