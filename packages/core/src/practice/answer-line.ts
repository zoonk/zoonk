import "server-only";
import {
  cleanPracticeLine,
  streamPracticeLine,
} from "@zoonk/ai/tasks/practice/write-practice-line";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { NOT_FOUND, type TeamsAnswer } from "../teams/access/teams-answer";
import { runOwn } from "./_utils/run-own";
import { lastState, lockRun, playRun } from "./practice-run";
import { readPracticeForModel } from "./see-run";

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
  const read = await runOwn({ capability: readPracticeForModel, company, sent: { runId } });

  if (read.status !== "ready") {
    return read;
  }

  const { channel, holdId, lines, page, userId } = read.data;
  const index = lines.findIndex((line) => line.requestId === requestId);
  const answered = lines[index + 1];

  if (channel !== "chat" || !lines[index]?.heard) {
    return NOT_FOUND;
  }

  if (answered) {
    return { data: { kind: "saved", words: answered.words }, status: "ready" };
  }

  const { hides, person, story, wants } = page.scene;

  const { generation } = streamPracticeLine({
    analytics: { contentScope: "personal", distinctId: userId, holdId: holdId ?? undefined },
    channel,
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

  return {
    data: { kind: "stream", saved: save(), stream: generation.textStream },
    status: "ready",
  };
}
