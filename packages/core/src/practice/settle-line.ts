import { PRACTICE_DANGERS } from "@zoonk/ai/tasks/practice/practice-marks";
import { PRACTICE_MOODS, PRACTICE_REASONS } from "@zoonk/ai/tasks/practice/practice-turn";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { notThere } from "../teams/access/teams-answer";
import { stopForDanger } from "./claim-line";
import { heardSchema, lastState, lockRun, playRun, runResultSchema } from "./practice-run";

const heardLineSchema = z.object({
  danger: z.enum(PRACTICE_DANGERS).nullable(),
  /** They left. Null while they're there. */
  leaves: z.enum(["agreed", "fedUp", "outOfTime"]).nullable(),
  /** How they take it, for whoever words or voices the answer. It never reaches the person's device. */
  turn: z.object({
    mood: z.enum(PRACTICE_MOODS),
    reason: z.enum(PRACTICE_REASONS),
    reveal: z.enum(["all", "none", "part"]),
  }),
});

/** Moves the mood by what the marks say, once for each line. For `hearLine` alone. */
export const settlePracticeLine = defineOwnChange({
  input: z.strictObject({
    danger: z.enum(PRACTICE_DANGERS).nullable(),
    /** Null for a line that was already marked. */
    heard: heardSchema.nullable(),
    requestId: uuidSchema(),
    runId: uuidSchema(),
  }),
  name: "settlePracticeLine",
  output: heardLineSchema,
  run: async ({ db, now }, { danger, heard, requestId, runId }) => {
    const open = await lockRun(db, runId);
    const line = open.lines.find((said) => said.requestId === requestId);
    const { turn: before } = lastState(playRun(open));

    if (open.result.danger) {
      return { danger: open.result.danger, leaves: null, turn: before };
    }

    if (!line) {
      return notThere();
    }

    if (danger && !line.heard) {
      await db.practiceLine.deleteMany({ where: { id: line.id } });
      await stopForDanger({ danger, db, now, open });
      return { danger, leaves: null, turn: before };
    }

    if (line.heard || !heard) {
      const { leaves, turn } = lastState(playRun(open));
      return { danger: null, leaves, turn };
    }

    const lines = open.lines.map((said) => (said.id === line.id ? { ...said, heard } : said));
    const { leaves, mood, turn } = lastState(playRun({ lines, page: open.page }));

    await db.practiceLine.updateMany({ data: { marks: heard, mood }, where: { id: line.id } });

    await db.practiceRun.updateMany({
      data: {
        mood,
        ...(leaves && {
          endedAt: now,
          ending: "theyLeft",
          result: runResultSchema.parse({ ...open.result, counts: true, leaves }),
        }),
      },
      where: { endedAt: null, id: runId },
    });

    return { danger: null, leaves, turn };
  },
});
