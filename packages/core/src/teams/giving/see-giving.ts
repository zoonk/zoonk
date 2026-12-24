import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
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
  run: async ({ actor, db }, { assignmentId }) => {
    const { forEveryone, to } = await readGiving({ actor, db, tx: prisma }, assignmentId);
    const open = { assignmentId, doneOn: null, person: { leftOn: null } };

    const [started, notYet] = await Promise.all([
      db.teamsWork.count({ where: { ...open, startedOn: { not: null } } }),
      db.teamsWork.count({ where: { ...open, startedOn: null } }),
    ]);

    return { forEveryone, notYet, started, to: nameSome(to) };
  },
  tool: false,
});
