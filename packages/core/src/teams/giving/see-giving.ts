import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { nameSome, readGiving } from "./_utils/read-giving";

/** What taking something back would do, read before anybody presses: who has it, and how far they are. */
export const seeGiving = defineTeamsRead({
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeGiving",
  needs: "leads",
  output: z.object({
    forEveryone: z.boolean(),
    /** Whoever has it and didn't start: it leaves their list. */
    notYet: z.int().nonnegative(),
    /** Whoever began: they finish it. */
    started: z.int().nonnegative(),
    /** The teams and people it was given to. Empty when there are too many to name, or it's for everybody. */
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
