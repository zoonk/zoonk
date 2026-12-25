import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { notThere, refuse } from "../teams/access/teams-answer";
import { lockRun, runResultSchema } from "./practice-run";

export const dropPracticeLine = defineOwnChange({
  input: z.strictObject({ position: z.int().min(0), runId: uuidSchema() }),
  name: "dropPracticeLine",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ db }, { position, runId }) => {
    const { lines, result, run } = await lockRun(db, runId);

    if (!run.endedAt) {
      return refuse("notEnded");
    }

    const line = lines.find((said) => said.position === position && said.side === "person");

    if (!line) {
      return notThere();
    }

    if (!line.isDropped) {
      await db
        .update(tables.practiceLines)
        .set({ isDropped: true })
        .where(eq(tables.practiceLines.id, line.id));

      await db
        .update(tables.practiceRuns)
        .set({ result: runResultSchema.parse({ ...result, review: null, reviewClaimedAt: null }) })
        .where(eq(tables.practiceRuns.id, runId));
    }

    return { runId };
  },
});
