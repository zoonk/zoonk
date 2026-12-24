import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { refuse } from "../teams/access/teams-answer";
import { eraseRuns } from "./_utils/erase-runs";
import { lockRun } from "./practice-run";

/** Deletes one that ended, with every word of it. A work it finished stays practiced. */
export const deletePractice = defineOwnChange({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "deletePractice",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ db }, { runId }) => {
    const { run } = await lockRun(db, runId);

    if (!run.endedAt) {
      return refuse("notEnded");
    }

    await eraseRuns(db, [run]);
    return { runId };
  },
});
