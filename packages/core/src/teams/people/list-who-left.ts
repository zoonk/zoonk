import "server-only";
import { asc, db, desc, sql } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { searchByWords } from "@zoonk/utils/word-search";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { readToday } from "./_utils/read-today";
import { findWhoIsGone } from "./forget-who-left";

const MAX_SEARCH = 80;

export const listWhoLeft = defineTeamsRead({
  input: z.strictObject({ search: z.string().trim().max(MAX_SEARCH).optional() }),
  name: "listWhoLeft",
  needs: "runs",
  output: z.object({
    people: z.array(z.object({ id: uuidSchema(), leftOn: z.date(), name: z.string() })),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ actor, db: client, now }, { search }) => {
    const [{ kept }, { today }] = await Promise.all([
      findWhoIsGone(systemDb(db, actor.organizationId), now),
      readToday(client, now),
    ]);

    const ids = kept.map(({ id }) => id);

    const [found, here] = await Promise.all([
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
        where: { id: { in: ids } },
      }),
      client.query.teamsPeople.findMany({
        columns: { id: true },
        where: { id: { in: ids }, leftOn: { isNull: true } },
      }),
    ]);

    // From the day after their last one, before our job ends their stay too.
    const isHere = new Set(here.map(({ id }) => id));

    const people = found.map(({ leavesOn, leftOn, ...person }) => ({
      ...person,
      leftOn: leftOn ?? (isHere.has(person.id) ? null : leavesOn),
    }));

    // Somebody who joined again has a row for each time, and only the last one is theirs to come back to.
    const lastOf = new Map(people.toReversed().map(({ id, userId }) => [userId ?? id, id]));

    const left = people.flatMap(({ approvedAt, id, leftOn, name, userId }) =>
      leftOn && approvedAt && lastOf.get(userId ?? id) === id ? [{ id, leftOn, name }] : [],
    );

    return {
      people: search ? searchByWords(left, { search, toText: ({ name }) => name }) : left,
      today,
    };
  },
  tool: false,
});
