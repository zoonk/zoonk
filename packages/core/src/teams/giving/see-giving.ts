import "server-only";
import { type Filter, db, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { nameSome, readGiving } from "./_utils/read-giving";

export const seeGiving = defineTeamsRead({
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeGiving",
  needs: "leads",
  output: z.object({
    forEveryone: z.boolean(),
    notYet: z.int().nonnegative(),
    started: z.int().nonnegative(),
    to: z.array(z.string()),
  }),
  reach: "people",
  run: async ({ actor, db: client }, { assignmentId }) => {
    const { forEveryone, to } = await readGiving({ actor, db: client, tx: db }, assignmentId);

    const open = {
      assignmentId,
      doneOn: { isNull: true },
      person: { leftOn: { isNull: true } },
    } satisfies Filter<"teamsWorks">;

    const [started, notYet] = await Promise.all([
      client.$count(
        tables.teamsWorks,
        matching.teamsWorks({ ...open, startedOn: { isNotNull: true } }),
      ),
      client.$count(
        tables.teamsWorks,
        matching.teamsWorks({ ...open, startedOn: { isNull: true } }),
      ),
    ]);

    return { forEveryone, notYet, started, to: nameSome(to) };
  },
  tool: false,
});
