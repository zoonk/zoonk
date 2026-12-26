import "server-only";
import { asc, db, desc, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { searchByWords } from "@zoonk/utils/word-search";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { readToday } from "./_utils/read-today";
import { findWhoIsGone } from "./forget-who-left";

const MAX_SEARCH = 80;
const PAGE_SIZE = 50;

type Row = { id: string; userId: string | null };

/** Somebody who joined again has a row for each time, all of one account. */
const toWhom = ({ id, userId }: Row) => userId ?? id;

/** Whoever the company still has something of, by any row they had. */
async function findRecorded(client: PeopleDb): Promise<Set<string>> {
  const by = { by: ["personId"] } as const;

  const found = await Promise.all([
    client.$groups(tables.teamsProofs, by),
    client.$groups(tables.teamsWorks, by, matching.teamsWorks({ doneOn: { isNotNull: true } })),
  ]);

  return new Set(found.flat().map(({ personId }) => personId));
}

/**
 * Whoever may still be brought back, and everybody else whose records the company has, the last to leave first. Once it
 * deleted those, a name with nothing behind it isn't listed.
 */
export const listWhoLeft = defineTeamsRead({
  input: z.strictObject({
    after: uuidSchema().optional(),
    search: z.string().trim().max(MAX_SEARCH).optional(),
  }),
  name: "listWhoLeft",
  needs: "runs",
  output: z.object({
    next: uuidSchema().nullable(),
    people: z.array(
      z.object({ canComeBack: z.boolean(), id: uuidSchema(), leftOn: z.date(), name: z.string() }),
    ),
    today: z.date(),
    total: z.int().nonnegative(),
  }),
  reach: "people",
  run: async ({ actor, db: client, now }, { after, search }) => {
    const [{ kept }, { today }, recorded, found, here] = await Promise.all([
      findWhoIsGone(systemDb(db, actor.organizationId), now),
      readToday(client, now),
      findRecorded(client),
      client.query.teamsPeople.findMany({
        columns: {
          approvedAt: true,
          id: true,
          leavesOn: true,
          leftOn: true,
          name: true,
          userId: true,
        },
        orderBy: (row) => [
          desc(sql`coalesce(${row.leftOn}, ${row.leavesOn})`),
          desc(row.createdAt),
          asc(row.id),
        ],
      }),
      client.query.teamsPeople.findMany({
        columns: { id: true },
        where: { leftOn: { isNull: true } },
      }),
    ]);

    // From the day after their last one, before our job ends their stay too.
    const isHere = new Set(here.map(({ id }) => id));
    const isKept = new Set(kept.map(({ id }) => id));

    const people = found.map(({ leavesOn, leftOn, ...person }) => ({
      ...person,
      leftOn: leftOn ?? (isHere.has(person.id) ? null : leavesOn),
    }));

    // Only the last one is theirs to come back to.
    const lastOf = new Map(people.toReversed().map((person) => [toWhom(person), person.id]));

    const hasRecords = new Set(
      people.filter(({ id }) => recorded.has(id)).map((person) => toWhom(person)),
    );

    const left = people.flatMap(({ approvedAt, id, leftOn, name, userId }) => {
      const whom = toWhom({ id, userId });
      const canComeBack = isKept.has(id);

      return leftOn &&
        approvedAt &&
        lastOf.get(whom) === id &&
        (canComeBack || hasRecords.has(whom))
        ? [{ canComeBack, id, leftOn, name }]
        : [];
    });

    const named = search ? searchByWords(left, { search, toText: ({ name }) => name }) : left;
    const from = after ? named.findIndex(({ id }) => id === after) + 1 : 0;
    const page = named.slice(from, from + PAGE_SIZE);

    return {
      next: from + PAGE_SIZE < named.length ? (page.at(-1)?.id ?? null) : null,
      people: page,
      today,
      total: named.length,
    };
  },
  tool: false,
});
