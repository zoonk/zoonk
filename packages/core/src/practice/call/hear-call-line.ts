import "server-only";
import { type PracticeDanger } from "@zoonk/ai/tasks/practice/practice-marks";
import { getDoorNote, getMoodNote } from "@zoonk/ai/tasks/practice/speak-on-call";
import { writePracticeLine } from "@zoonk/ai/tasks/practice/write-practice-line";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { markLiveCallActive } from "../../live-calls/mark-live-call-active";
import { defineOwnChange } from "../../teams/access/define-teams-capability";
import { NOT_FOUND, type TeamsAnswer } from "../../teams/access/teams-answer";
import { runOwn } from "../_utils/run-own";
import { savePracticeAnswer } from "../answer-line";
import { hearLine } from "../hear-line";
import { lastState, lockRun, playRun } from "../practice-run";
import { readPracticeForModel } from "../see-run";
import { readCallPerson } from "./open-call";

const MAX_SAID = 1000;

const said = z
  .string()
  .trim()
  .transform((words) => words.slice(0, MAX_SAID));

export const callLineInput = z.strictObject({
  company: z.string().min(1),
  connectionId: uuidSchema(),
  requestId: uuidSchema(),
  runId: uuidSchema(),
});

export const heardCallLineInput = callLineInput.extend({
  /** What the other person said to the line before, as the call wrote it down. */
  answered: said,
  text: said,
});

export const callDoorInput = callLineInput.extend({
  /** The words they started this answer with, by themselves. */
  started: said,
});

/** Keeps what the other person said on a call, after the line it answers. Theirs are words, never marks. */
export const saveSaidOnCall = defineOwnChange({
  input: z.strictObject({ runId: uuidSchema(), words: z.string() }),
  name: "saveSaidOnCall",
  output: z.object({ isSaved: z.boolean() }),
  run: async ({ db }, { runId, words }) => {
    const { lines, run } = await lockRun(db, runId);
    const last = lines.at(-1);

    if (run.channel !== "phone" || !last || words === "") {
      return { isSaved: false };
    }

    if (last.side === "other") {
      // Cut off before the end of what our writer gave them, so only that much was said.
      if (last.words !== words && last.words.startsWith(words)) {
        await db.practiceLine.updateMany({ data: { words }, where: { id: last.id } });
        return { isSaved: true };
      }

      return { isSaved: false };
    }

    await db.practiceLine.create({
      data: { mood: run.mood, position: last.position + 1, runId, side: "other", words },
    });

    return { isSaved: true };
  },
});

export type HeardOnCall = {
  danger: PracticeDanger | null;
  /** They leave, once they said their last words. */
  leaves: boolean;
  /** The voice's note for whatever comes next. */
  note: string;
  /** Our rules let them say something only the server has: a yes, a goodbye or what they hid. */
  opensDoor: boolean;
};

/** One line said on a call: marked and weighed as in the chat, while the voice already answers it. */
export async function hearCallLine({
  answered,
  company,
  connectionId,
  requestId,
  runId,
  text,
}: z.output<typeof heardCallLineInput>): Promise<TeamsAnswer<HeardOnCall>> {
  const person = await runOwn({ capability: readCallPerson, company, sent: { runId } });

  if (person.status !== "ready") {
    return person;
  }

  const { userId } = person.data;

  if (!(await markLiveCallActive({ connectionId, ownerId: runId, userId }))) {
    return NOT_FOUND;
  }

  const saved = await runOwn({
    capability: saveSaidOnCall,
    company,
    sent: { runId, words: answered },
  });

  if (saved.status !== "ready") {
    return saved;
  }

  const heard = await hearLine({ company, requestId, runId, text });

  if (heard.status !== "ready") {
    return heard;
  }

  const { danger, leaves, turn } = heard.data;

  return {
    data: {
      danger,
      leaves: leaves !== null,
      note: getMoodNote(turn.mood),
      opensDoor: heard.data.opensDoor,
    },
    status: "ready",
  };
}

/** What was saved for this line already, without the words the voice started with. */
function withoutStart(words: string, started: string): string {
  return words.startsWith(started) ? words.slice(started.length).trim() : words;
}

/**
 * What the other person says once a door opened, going on from the words the voice started with. Written
 * once: the same line asked again gets the same words.
 */
export async function openCallDoor({
  company,
  requestId,
  runId,
  started,
}: z.output<typeof callDoorInput>): Promise<TeamsAnswer<{ note: string }>> {
  const read = await runOwn({ capability: readPracticeForModel, company, sent: { runId } });

  if (read.status !== "ready") {
    return read;
  }

  const { channel, holdId, lines, page, userId } = read.data;
  const index = lines.findIndex((line) => line.requestId === requestId);

  if (channel !== "phone" || !lines[index]?.heard) {
    return NOT_FOUND;
  }

  const upTo = lines.slice(0, index + 1);
  const { turn } = lastState(playRun({ lines: upTo, page }));
  const answered = lines[index + 1];

  if (answered) {
    const words = withoutStart(answered.words, started);
    return { data: { note: getDoorNote({ mood: turn.mood, words }) }, status: "ready" };
  }

  const { hides, person, story, wants } = page.scene;

  const { data } = await writePracticeLine({
    analytics: { contentScope: "personal", distinctId: userId, holdId: holdId ?? undefined },
    channel,
    language: page.language,
    said: [
      ...upTo.filter(({ isDropped }) => !isDropped),
      ...(started ? [{ side: "other" as const, words: started }] : []),
    ],
    speaker: { hides, person, story, wants },
    turn,
  });

  const words = data.words.replaceAll("\n", " ");

  const kept = await runOwn({
    capability: savePracticeAnswer,
    company,
    sent: { requestId, runId, words: `${started} ${words}`.trim() },
  });

  return kept.status === "ready"
    ? {
        data: {
          note: getDoorNote({ mood: turn.mood, words: withoutStart(kept.data.words, started) }),
        },
        status: "ready",
      }
    : kept;
}
