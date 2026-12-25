import { asc, type Filter, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { WORKS_THERE, findPeopleByName } from "./_utils/find-by-name";
import { readToday } from "./_utils/read-today";

const PAGE_SIZE = 50;
const MAX_SEARCH = 80;

const personSchema = z.object({
  firstDay: z.date().nullable(),
  groups: z.array(z.object({ id: uuidSchema(), leads: z.boolean(), name: z.string() })),
  hasCome: z.boolean(),
  hasEmail: z.boolean(),
  id: uuidSchema(),
  lead: z.string().nullable(),
  name: z.string(),
  role: z.enum(["learns", "writes", "runs", "owns"]),
  toGo: z.int().nonnegative(),
});

const OWN_GROUPS = {
  include: { group: { select: { id: true, name: true } } },
  orderBy: [{ joinedOn: "asc" as const }, { groupId: "asc" as const }],
};

function findGroupLeads(db: PeopleDb, groupIds: readonly string[]) {
  return db.query.teamsGroupPeople.findMany({
    with: { person: { columns: { id: true, name: true } } },
    orderBy: (row) => [asc(row.joinedOn), asc(row.personId)],
    where: { groupId: { in: [...groupIds] }, leads: true, person: { leftOn: { isNull: true } } },
  });
}

export const listPeople = defineTeamsRead({
  input: z.strictObject({
    after: uuidSchema().optional(),
    groupId: uuidSchema().optional(),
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
  run: async ({ db, now }, { after, groupId, search }) => {
    const named = search ? await findPeopleByName(db, search) : null;

    const where = {
      ...WORKS_THERE,
      ...(groupId && { groups: { groupId } }),
      ...(named && { id: { in: named.map(({ id }) => id) } }),
    } satisfies Filter<"teamsPeople">;

    const [found, total] = await Promise.all([
      db.teamsPerson.findMany({
        include: { _count: { select: { works: { where: { doneOn: null } } } }, groups: OWN_GROUPS },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        take: PAGE_SIZE + 1,
        where,
        ...(after && { cursor: { id: after }, skip: 1 }),
      }),
      db.$count(tables.teamsPeople, matching.teamsPeople(where)),
    ]);

    const people = found.slice(0, PAGE_SIZE);

    const leads = await findGroupLeads(db, [
      ...new Set(people.flatMap(({ groups }) => groups.map((own) => own.groupId))),
    ]);

    const findLead = (id: string, groups: readonly { groupId: string }[]) =>
      leads.find(
        (lead) => lead.personId !== id && groups.some((own) => own.groupId === lead.groupId),
      )?.person.name ?? null;

    const { today } = await readToday(db, now);

    return {
      next: found.length > PAGE_SIZE ? (people.at(-1)?.id ?? null) : null,
      people: people.map(({ _count, email, firstDay, groups, id, name, role, userId }) => ({
        firstDay: firstDay && firstDay > today ? firstDay : null,
        groups: groups.map(({ group, leads: isLead }) => ({ ...group, leads: isLead })),
        hasCome: userId !== null,
        hasEmail: email !== null,
        id,
        lead: findLead(id, groups),
        name,
        role,
        toGo: _count.works,
      })),
      total,
    };
  },
  tool: false,
});
