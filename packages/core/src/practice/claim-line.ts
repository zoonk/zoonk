import { PRACTICE_DANGERS } from "@zoonk/ai/tasks/practice/practice-marks";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { notThere, refuse } from "../teams/access/teams-answer";
import { closeRun } from "./_utils/close-run";
import { findSaidDanger } from "./danger/said-danger";
import { lockRun } from "./practice-run";

const MAX_CHARACTERS = 1000;
/** Marks take a second or two. After this, whoever was marking a line isn't coming back. */
const MARKING_SECONDS = 20;

export const practiceLineInput = z.strictObject({
  requestId: uuidSchema(),
  runId: uuidSchema(),
  text: z.string().trim().max(MAX_CHARACTERS),
});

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
  run: async ({ actor: { organizationId }, db, now, tx }, { requestId, runId, text }) => {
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

    // On a call somebody goes on before the other person said anything, or after a line nobody heard.
    if (last?.side === "person" && run.channel !== "phone") {
      return refuse("busy");
    }

    const danger = findSaidDanger(text);

    if (danger) {
      await closeRun({ db, ending: "danger", now, open, organizationId, result: { danger }, tx });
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
