import "server-only";
import {
  cleanPracticeLine,
  streamPracticeLine,
} from "@zoonk/ai/tasks/practice/write-practice-line";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { type TeamsAnswer, notThere, refuse } from "../teams/access/teams-answer";
import { runOwn } from "./_utils/run-own";
import { lastState, lockRun, playRun, runResultSchema } from "./practice-run";
import { readPracticeForModel } from "./see-run";

/** An answer takes two seconds. After this, whoever was having it written isn't coming back. */
const ANSWERING_SECONDS = 20;

/**
 * Takes the answer to one line before a model writes it, so a second tab or a line sent again never pays for
 * another. For `answerLine` alone.
 */
export const claimPracticeAnswer = defineOwnChange({
  input: z.strictObject({ requestId: uuidSchema(), runId: uuidSchema() }),
  name: "claimPracticeAnswer",
  output: z.object({
    claimedAt: z.number(),
    /** The answer it already has. */
    words: z.string().nullable(),
  }),
  run: async ({ db, now }, { requestId, runId }) => {
    const { lines, result, run } = await lockRun(db, runId);
    const index = lines.findIndex((line) => line.requestId === requestId);
    const claimedAt = now.getTime();

    if (run.channel !== "chat" || !lines[index]?.heard) {
      return notThere();
    }

    const answered = lines[index + 1];

    if (answered) {
      return { claimedAt, words: answered.words };
    }

    const { answering } = result;

    if (
      answering?.requestId === requestId &&
      claimedAt - answering.at < ANSWERING_SECONDS * MS_PER_SECOND
    ) {
      return refuse("busy");
    }

    await db.practiceRun.updateMany({
      data: {
        result: runResultSchema.parse({ ...result, answering: { at: claimedAt, requestId } }),
      },
      where: { id: runId },
    });

    return { claimedAt, words: null };
  },
});

/** Gives back a claim whose model failed, so trying again doesn't wait. For `answerLine` alone. */
export const releasePracticeAnswer = defineOwnChange({
  input: z.strictObject({ claimedAt: z.number(), runId: uuidSchema() }),
  name: "releasePracticeAnswer",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ db }, { claimedAt, runId }) => {
    const { result } = await lockRun(db, runId);

    // An old claim that somebody else took since is theirs.
    if (result.answering?.at === claimedAt) {
      await db.practiceRun.updateMany({
        data: { result: runResultSchema.parse({ ...result, answering: null }) },
        where: { id: runId },
      });
    }

    return { runId };
  },
});

/** Keeps the other person's answer to one line, once. For `answerLine` alone. */
export const savePracticeAnswer = defineOwnChange({
  input: z.strictObject({ requestId: uuidSchema(), runId: uuidSchema(), words: z.string().min(1) }),
  name: "savePracticeAnswer",
  output: z.object({ words: z.string() }),
  run: async ({ db }, { requestId, runId, words }) => {
    const { lines, run } = await lockRun(db, runId);
    const index = lines.findIndex((line) => line.requestId === requestId);
    const line = lines[index];
    const answered = lines[index + 1];

    if (!line || answered) {
      return { words: answered?.words ?? "" };
    }

    await db.practiceLine.create({
      data: { mood: run.mood, position: line.position + 1, runId, side: "other", words },
    });

    return { words };
  },
});

export type PracticeAnswer =
  | { kind: "saved"; words: string }
  | {
      kind: "stream";
      /** Settles once the answer is kept, or fails with it. Whoever streams it waits for this too. */
      saved: Promise<string>;
      stream: ReadableStream<string>;
    };

/** What the other person says to a line that was heard, by chat, in the mood our rules left them in. */
export async function answerLine({
  company,
  requestId,
  runId,
}: {
  company: string;
  requestId: string;
  runId: string;
}): Promise<TeamsAnswer<PracticeAnswer>> {
  const claimed = await runOwn({
    capability: claimPracticeAnswer,
    company,
    sent: { requestId, runId },
  });

  if (claimed.status !== "ready") {
    return claimed;
  }

  const { claimedAt, words: already } = claimed.data;

  if (already !== null) {
    return { data: { kind: "saved", words: already }, status: "ready" };
  }

  const read = await runOwn({ capability: readPracticeForModel, company, sent: { runId } });

  if (read.status !== "ready") {
    return read;
  }

  const { holdId, lines, page, userId } = read.data;
  const { hides, person, story, wants } = page.scene;

  const { generation } = streamPracticeLine({
    analytics: { contentScope: "personal", distinctId: userId, holdId: holdId ?? undefined },
    channel: "chat",
    language: page.language,
    said: lines.filter(({ isDropped }) => !isDropped),
    speaker: { hides, person, story, wants },
    turn: lastState(playRun({ lines, page })).turn,
  });

  async function save(): Promise<string> {
    const words = cleanPracticeLine(await generation.text);

    const kept = await runOwn({
      capability: savePracticeAnswer,
      company,
      sent: { requestId, runId, words },
    });

    if (kept.status !== "ready") {
      throw new Error(`The answer to a practice line wasn't kept: ${kept.status}`);
    }

    return kept.data.words;
  }

  const saved = save().catch(async (error: unknown) => {
    await safeAsync(() =>
      runOwn({ capability: releasePracticeAnswer, company, sent: { claimedAt, runId } }),
    );

    throw error;
  });

  return { data: { kind: "stream", saved, stream: generation.textStream }, status: "ready" };
}
