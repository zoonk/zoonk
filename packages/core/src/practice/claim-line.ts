import { PRACTICE_DANGERS, type PracticeDanger } from "@zoonk/ai/tasks/practice/practice-marks";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { type OwnDb } from "../teams/access/own-db";
import { notThere, refuse } from "../teams/access/teams-answer";
import { findSaidDanger } from "./danger/said-danger";
import { type OpenRun, lockRun, runResultSchema } from "./practice-run";

const MAX_CHARACTERS = 1000;
/** Marks take a second or two. After this, whoever was marking a line isn't coming back. */
const MARKING_SECONDS = 20;

export const practiceLineInput = z.strictObject({
  requestId: uuidSchema(),
  runId: uuidSchema(),
  text: z.string().trim().max(MAX_CHARACTERS),
});

/** Stops the scene. What they said isn't kept, and nobody is told. */
export async function stopForDanger({
  danger,
  db,
  now,
  open: { result, run },
}: {
  danger: PracticeDanger;
  db: OwnDb;
  now: Date;
  open: OpenRun;
}): Promise<void> {
  await db.practiceRun.updateMany({
    data: { endedAt: now, ending: "danger", result: runResultSchema.parse({ ...result, danger }) },
    where: { id: run.id },
  });
}

/**
 * Takes one line of the person's, once. The same request again finds its line, and another one waits until the
 * other person has answered. For `hearLine` alone.
 */
export const claimPracticeLine = defineOwnChange({
  input: practiceLineInput,
  name: "claimPracticeLine",
  output: z.object({
    danger: z.enum(PRACTICE_DANGERS).nullable(),
    /** Whether its marks are still to make. */
    needsMarks: z.boolean(),
  }),
  run: async ({ db, now }, { requestId, runId, text }) => {
    const open = await lockRun(db, runId);
    const { lines, result, run } = open;
    const same = lines.find((line) => line.requestId === requestId);

    if (run.channel === "colleague") {
      return notThere();
    }

    if (result.danger) {
      return { danger: result.danger, needsMarks: false };
    }

    if (same?.heard) {
      return { danger: null, needsMarks: false };
    }

    if (run.endedAt) {
      return refuse("ended");
    }

    if (same) {
      if (now.getTime() - same.createdAt.getTime() < MARKING_SECONDS * MS_PER_SECOND) {
        return refuse("busy");
      }

      await db.practiceLine.updateMany({ data: { createdAt: now }, where: { id: same.id } });
      return { danger: null, needsMarks: true };
    }

    const last = lines.at(-1);

    if (last?.side === "person") {
      return refuse("busy");
    }

    const danger = findSaidDanger(text);

    if (danger) {
      await stopForDanger({ danger, db, now, open });
      return { danger, needsMarks: false };
    }

    await db.practiceLine.create({
      data: {
        mood: run.mood,
        position: (last?.position ?? -1) + 1,
        requestId,
        runId,
        side: "person",
        words: text,
      },
    });

    return { danger: null, needsMarks: true };
  },
});
