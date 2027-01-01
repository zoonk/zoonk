import { desc, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { listRecent } from "../joining/_utils/dropped-list";
import { pastListSchema } from "./_utils/past-list";
import { listLoose, looseSchema } from "./loose-records";

/** The ones added in the last 30 days, and the ones that wait for their people. */
export const listPastLists = defineTeamsRead({
  input: z.strictObject({}),
  name: "listPastLists",
  needs: "runs",
  output: z.object({
    added: z.array(
      z.object({
        addedAt: z.date(),
        fileName: z.string().nullable(),
        id: uuidSchema(),
        records: z.int().positive(),
      }),
    ),
    /** Kept by their own name, since nobody said yet which of the company's trainings they count for. */
    loose: z.array(looseSchema),
    /** Kept until their people are there. */
    waiting: z.array(
      z.object({ fileName: z.string().nullable(), id: uuidSchema(), people: z.int().positive() }),
    ),
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const [recent, waits, loose] = await Promise.all([
      listRecent(db, { kind: "proofs", now }),
      db.query.teamsImports.findMany({
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where: { appliedAt: { isNull: true }, kind: "proofs", undoneAt: { isNull: true } },
      }),
      listLoose(db),
    ]);

    const lists = recent.filter(({ undoneAt }) => !undoneAt);

    const counts = await db.$groups(
      tables.teamsProofs,
      { by: ["importId"] },
      matching.teamsProofs({ correctedBy: false, importId: { in: lists.map(({ id }) => id) } }),
    );

    const recordsOf = new Map(counts.map(({ count, importId }) => [importId, count]));

    return {
      added: lists.flatMap(({ appliedAt, fileName, id }) => {
        const records = recordsOf.get(id);
        return appliedAt && records ? [{ addedAt: appliedAt, fileName, id, records }] : [];
      }),
      loose,
      waiting: waits.flatMap(({ fileName, id, rows }) => {
        const { data } = pastListSchema.safeParse(rows);
        const people = new Set(data?.lines.map(({ name }) => normalizeString(name))).size;
        return data?.isKept && people > 0 ? [{ fileName, id, people }] : [];
      }),
    };
  },
  tool: false,
});
