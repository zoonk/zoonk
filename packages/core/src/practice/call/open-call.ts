import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../../teams/access/define-teams-capability";
import { type OwnScope } from "../../teams/access/own-db";
import { notThere } from "../../teams/access/teams-answer";

/** Whose call it is, once we know the run is theirs. For the call's own functions alone, never a page. */
export const readCallPerson = defineOwnRead({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "readCallPerson",
  output: z.object({
    organizationId: z.string(),
    personId: z.string(),
    role: z.enum(["learns", "owns", "runs", "writes"]),
    userId: z.string(),
  }) satisfies z.ZodType<OwnScope>,
  run: async ({ actor, db }, { runId }) => {
    const run = await db.practiceRun.findFirst({ where: { channel: "phone", id: runId } });
    return run ? actor : notThere();
  },
});
