import { PRACTICE_DANGERS } from "@zoonk/ai/tasks/practice/practice-marks";
import { type PracticeRun, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { markLiveCallActive } from "../live-calls/mark-live-call-active";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { matching } from "../teams/access/matching";
import { notThere, refuse } from "../teams/access/teams-answer";
import { closeRun } from "./_utils/close-run";
import { keepSignIn } from "./_utils/keep-sign-in";
import { COMING, LOST_MS } from "./_utils/when-free";
import { saveSaid } from "./call/save-said";
import { findSaidDanger } from "./danger/said-danger";
import { type RunLine, lockRun } from "./practice-run";
import { practiceForModelSchema, toPracticeForModel } from "./see-run";

const MAX_CHARACTERS = 1000;

/** Our own page sends one after the other, so only a script has more of them being marked at once. */
const MAX_WAITING = 3;

/** Far past a whole call. A sentence can't go on for ever, or a script would have it marked for ever. */
const LAST_POSITION = 60;

export const practiceLineInput = z.strictObject({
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
 * Weighed as one, whole. What they said first stays in, so nobody takes a line back by going on. One that was
 * still waiting for its marks is thrown away with them. One too long to join stays a line of its own.
 */
function goOnFrom(lines: readonly RunLine[], text: string): { gone: RunLine[]; words: string } {
  const from = lines.findLastIndex(({ side }) => side === "person");
  const first = lines[from];
  const before = first?.words ?? "";
  const words = text.startsWith(before) ? text : `${before} ${text}`;
  const isPast = (lines.at(-1)?.position ?? 0) >= LAST_POSITION;

  return !first || isPast || words.length > MAX_CHARACTERS
    ? { gone: [], words: text }
    : { gone: lines.slice(from), words };
}

const callSchema = z.strictObject({ answered: z.string(), connectionId: uuidSchema() });

/** A line of a call comes from whoever is on it, and any other from the chat. */
async function maySay({
  call,
  run,
  tx,
  userId,
}: {
  call?: z.output<typeof callSchema>;
  run: PracticeRun;
  tx: TransactionClient;
  userId: string;
}): Promise<boolean> {
  if (run.channel !== "phone" || !call) {
    return run.channel === "chat" && !call;
  }

  const { connectionId } = call;
  const live = { client: tx, connectionId, ownerId: run.id, userId };
  return (await markLiveCallActive(live)) !== null;
}

/**
 * The same request again finds its line, and another one waits until the other person has answered. For
 * `hearLine` alone.
 */
export const claimPracticeLine = defineOwnChange({
  input: practiceLineInput.extend({ call: callSchema.optional() }),
  name: "claimPracticeLine",
  output: z.object({
    claimedAt: z.date(),
    danger: z.enum(PRACTICE_DANGERS).nullable(),
    needsMarks: z.boolean(),
    practice: practiceForModelSchema,
  }),
  run: async ({ actor, db, now, tx }, { call, goesOn, requestId, runId, text }) => {
    const found = await lockRun(db, runId);
    const { result, run } = found;

    if (!(await maySay({ call, run, tx, userId: actor.userId }))) {
      return notThere();
    }

    const same = found.lines.find((line) => line.requestId === requestId);
    const practice = toPracticeForModel(found, actor);

    if (result.danger || same?.heard) {
      return { claimedAt: now, danger: result.danger, needsMarks: false, practice };
    }

    if (run.endedAt) {
      return refuse("ended");
    }

    if (same) {
      if (now.getTime() - same.createdAt.getTime() < LOST_MS) {
        return refuse(COMING);
      }

      await db
        .update(tables.practiceLines)
        .set({ createdAt: now })
        .where(eq(tables.practiceLines.id, same.id));

      return { claimedAt: now, danger: null, needsMarks: true, practice };
    }

    const lines = call ? await saveSaid({ db, open: found, words: call.answered }) : found.lines;
    const last = lines.at(-1);
    const { gone, words } = goesOn && call ? goOnFrom(lines, text) : { gone: [], words: text };
    const kept = lines.filter((line) => !gone.includes(line));

    // On a call somebody goes on before the other person said anything, or after a line nobody heard.
    if ((last?.side === "person" && !call) || countWaiting(kept, now) >= MAX_WAITING) {
      return refuse("busy");
    }

    await db
      .delete(tables.practiceLines)
      .where(matching.practiceLines({ id: { in: gone.map(({ id }) => id) } }));

    if (run.signedInWith !== actor.signedInWith) {
      await keepSignIn({ actor, db }, runId);
    }

    const danger = findSaidDanger(words);

    if (danger) {
      await closeRun({
        db,
        ending: "danger",
        now,
        open: { ...found, lines: kept },
        organizationId: actor.organizationId,
        result: { danger },
        tx,
      });

      return { claimedAt: now, danger, needsMarks: false, practice };
    }

    const line = foundRow(
      await db
        .insert(tables.practiceLines)
        .values({
          createdAt: now,
          mood: run.mood,
          position: (last?.position ?? -1) + 1,
          requestId,
          runId,
          side: "person",
          words,
        })
        .returning(),
    );

    return {
      claimedAt: now,
      danger: null,
      needsMarks: true,
      practice: toPracticeForModel({ ...found, lines: [...kept, { ...line, heard: null }] }, actor),
    };
  },
});

/** Sending the line again then doesn't wait. For `hearLine` alone. */
export const releasePracticeLine = defineOwnChange({
  input: z.strictObject({ claimedAt: z.date(), requestId: uuidSchema(), runId: uuidSchema() }),
  name: "releasePracticeLine",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ db }, { claimedAt, requestId, runId }) => {
    await lockRun(db, runId);

    // One that somebody else took over since has another time, and stays theirs.
    await db
      .update(tables.practiceLines)
      .set({ createdAt: new Date(claimedAt.getTime() - LOST_MS) })
      .where(matching.practiceLines({ createdAt: { eq: claimedAt }, requestId, runId }));

    return { runId };
  },
});
