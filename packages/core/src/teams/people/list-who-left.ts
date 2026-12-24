import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { searchByWords } from "@zoonk/utils/word-search";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { readToday } from "./_utils/read-today";
import { findWhoIsGone } from "./forget-who-left";

const MAX_SEARCH = 80;

/** Whoever left and can still be brought back with what's theirs, the last to leave first. */
export const listWhoLeft = defineTeamsRead({
  input: z.strictObject({ search: z.string().trim().max(MAX_SEARCH).optional() }),
  name: "listWhoLeft",
  needs: "runs",
  output: z.object({
    people: z.array(z.object({ id: uuidSchema(), leftOn: z.date(), name: z.string() })),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ actor, db, now }, { search }) => {
    const [{ kept }, { today }] = await Promise.all([
      findWhoIsGone(systemDb(prisma, actor.organizationId), now),
      readToday(db, now),
    ]);

    const people = await db.teamsPerson.findMany({
      orderBy: [{ leftOn: { nulls: "first", sort: "desc" } }, { createdAt: "desc" }, { id: "asc" }],
      select: { approvedAt: true, id: true, leftOn: true, name: true, userId: true },
      where: { id: { in: kept.map(({ id }) => id) } },
    });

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
