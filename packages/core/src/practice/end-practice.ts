import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { closeRun } from "./_utils/close-run";
import { lockRun } from "./practice-run";

/** The person hangs up or leaves the chat. One that already ended stays as it ended. */
export const endPractice = defineOwnChange({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "endPractice",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ actor: { organizationId }, db, now, tx }, { runId }) => {
    const open = await lockRun(db, runId);
    await closeRun({ db, ending: "personLeft", now, open, organizationId, tx });

    return { runId };
  },
});
