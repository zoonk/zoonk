import { PRACTICE_DANGERS } from "@zoonk/ai/tasks/practice/practice-marks";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { notThere, refuse } from "../teams/access/teams-answer";
import { closeRun } from "./_utils/close-run";
import { COMING, LOST_MS } from "./_utils/when-free";
import { findSaidDanger } from "./danger/said-danger";
import { type RunLine, lockRun } from "./practice-run";

const MAX_CHARACTERS = 1000;

/** Our own page sends one after the other, so only a script has more of them being marked at once. */
const MAX_WAITING = 3;

/** Far past a whole call. A sentence can't go on for ever, or a script would have it marked for ever. */
const LAST_POSITION = 60;

export const practiceLineInput = z.strictObject({
  /** On a call: the rest of the line before it, which they stopped in the middle of. */
  goesOn: z.boolean().default(false),
  requestId: uuidSchema(),
  runId: uuidSchema(),
  text: z.string().trim().max(MAX_CHARACTERS),
});

function countWaiting(lines: readonly RunLine[], now: Date): number {
  return lines.filter(
    ({ createdAt, heard, side }) =>
      side === "person" && heard === null && now.getTime() - createdAt.getTime() < LOST_MS,
  ).length;
}

/**
 * The line this one goes on from, with the word or two the other person got in: weighed as one, whole. What
 * they said first stays in, so nobody takes a line back by going on. One that's still waiting for its marks
 * stays a line of its own, and so does one too long to join.
 */
function goOnFrom(lines: readonly RunLine[], text: string): { gone: RunLine[]; words: string } {
  const from = lines.findLastIndex(({ side }) => side === "person");
  const first = lines[from];
  const words = `${first?.words ?? ""} ${text}`.trim();
  const isPast = (lines.at(-1)?.position ?? 0) >= LAST_POSITION;

  return !first?.heard || isPast || words.length > MAX_CHARACTERS
    ? { gone: [], words: text }
    : { gone: lines.slice(from), words };
}

/**
 * Takes one line of the person's, once. The same request again finds its line, and another one waits until the
 * other person has answered. For `hearLine` alone.
 */
export const claimPracticeLine = defineOwnChange({
  input: practiceLineInput,
  name: "claimPracticeLine",
  output: z.object({
    /** For `releasePracticeLine`, once there are marks to make. */
    claimedAt: z.date(),
    danger: z.enum(PRACTICE_DANGERS).nullable(),
    /** Whether its marks are still to make. */
    needsMarks: z.boolean(),
  }),
  run: async ({ actor: { organizationId }, db, now, tx }, { goesOn, requestId, runId, text }) => {
    const open = await lockRun(db, runId);
    const { lines, result, run } = open;
    const same = lines.find((line) => line.requestId === requestId);

    if (run.channel === "colleague") {
      return notThere();
    }

    if (result.danger) {
      return { claimedAt: now, danger: result.danger, needsMarks: false };
    }

    if (same?.heard) {
      return { claimedAt: now, danger: null, needsMarks: false };
    }

    if (run.endedAt) {
      return refuse("ended");
    }

    if (same) {
      if (now.getTime() - same.createdAt.getTime() < LOST_MS) {
        return refuse(COMING);
      }

      await db.practiceLine.updateMany({ data: { createdAt: now }, where: { id: same.id } });
      return { claimedAt: now, danger: null, needsMarks: true };
    }

    const last = lines.at(-1);

    // On a call somebody goes on before the other person said anything, or after a line nobody heard.
    if (last?.side === "person" && run.channel !== "phone") {
      return refuse("busy");
    }

    const { gone, words } =
      goesOn && run.channel === "phone" ? goOnFrom(lines, text) : { gone: [], words: text };

    if (countWaiting(lines, now) >= MAX_WAITING) {
      return refuse("busy");
    }

    const danger = findSaidDanger(words);

    if (danger) {
      await closeRun({ db, ending: "danger", now, open, organizationId, result: { danger }, tx });
      return { claimedAt: now, danger, needsMarks: false };
    }

    await db.practiceLine.deleteMany({ where: { id: { in: gone.map(({ id }) => id) } } });

    await db.practiceLine.create({
      data: {
        createdAt: now,
        mood: run.mood,
        position: (last?.position ?? -1) + 1,
        requestId,
        runId,
        side: "person",
        words,
      },
    });

    return { claimedAt: now, danger: null, needsMarks: true };
  },
});

/** Gives back a line whose marks failed, so sending it again doesn't wait. For `hearLine` alone. */
export const releasePracticeLine = defineOwnChange({
  input: z.strictObject({ claimedAt: z.date(), requestId: uuidSchema(), runId: uuidSchema() }),
  name: "releasePracticeLine",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ db }, { claimedAt, requestId, runId }) => {
    await lockRun(db, runId);

    // One that somebody else took over since has another time, and stays theirs.
    await db.practiceLine.updateMany({
      data: { createdAt: new Date(claimedAt.getTime() - LOST_MS) },
      where: { createdAt: claimedAt, requestId, runId },
    });

    return { runId };
  },
});
