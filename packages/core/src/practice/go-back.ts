import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { notThere } from "../teams/access/teams-answer";
import { lastState, playRun, readRun } from "./practice-run";
import { openRun } from "./start-practice";

/**
 * "From that moment again": a new run with everything said before one of the person's lines, in the mood the
 * other person was in then. The old one stays as it was.
 */
export const goBackInPractice = defineOwnChange({
  input: z.strictObject({ position: z.int().min(0), runId: uuidSchema() }),
  name: "goBackInPractice",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ actor, db, now, tx }, { position, runId }) => {
    const { lines, page, run } = await readRun(db, runId);
    const moment = lines.find((line) => line.position === position && line.side === "person");

    if (!moment || run.channel === "colleague") {
      return notThere();
    }

    const before = lines.filter((line) => line.position < position && !line.isDropped);
    const { mood } = lastState(playRun({ lines: before, page }));

    const opened = await openRun({
      actor,
      copied: {
        fromId: runId,
        lines: before,
        mood,
        ...(!run.situationId && { since: run.createdAt }),
      },
      data: { channel: run.channel, situationId: run.situationId, workId: run.workId },
      db,
      now,
      page,
      tx,
    });

    return opened;
  },
});
