import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { notThere, refuse } from "../teams/access/teams-answer";
import { lockRun, runResultSchema } from "./practice-run";

/** "I didn't say that": the line counts for nothing, and the end is read again without it. */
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
      await db.practiceLine.updateMany({ data: { isDropped: true }, where: { id: line.id } });

      await db.practiceRun.updateMany({
        data: { result: runResultSchema.parse({ ...result, review: null, reviewClaimedAt: null }) },
        where: { id: runId },
      });
    }

    return { runId };
  },
});
