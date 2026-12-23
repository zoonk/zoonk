import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { lockRun } from "./practice-run";

/** The person hangs up or leaves the chat. One that already ended stays as it ended. */
export const endPractice = defineOwnChange({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "endPractice",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ db, now }, { runId }) => {
    await lockRun(db, runId);

    await db.practiceRun.updateMany({
      data: { endedAt: now, ending: "personLeft" },
      where: { endedAt: null, id: runId },
    });

    return { runId };
  },
});
