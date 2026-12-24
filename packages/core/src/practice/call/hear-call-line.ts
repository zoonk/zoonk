import "server-only";
import { PRACTICE_MISSES, type PracticeDanger } from "@zoonk/ai/tasks/practice/practice-marks";
import {
  PRACTICE_MOODS,
  PRACTICE_REASONS,
  type PracticeTurn,
} from "@zoonk/ai/tasks/practice/practice-turn";
import { getDoorNote, getMoodNote } from "@zoonk/ai/tasks/practice/speak-on-call";
import { writePracticeLine } from "@zoonk/ai/tasks/practice/write-practice-line";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { markLiveCallActive } from "../../live-calls/mark-live-call-active";
import { defineOwnChange } from "../../teams/access/define-teams-capability";
import { NOT_FOUND, type TeamsAnswer, notThere, refuse } from "../../teams/access/teams-answer";
import { runOwn } from "../_utils/run-own";
import { hearLine } from "../hear-line";
import { lastState, lockRun, playRun } from "../practice-run";
import { readPracticeForModel } from "../see-run";
import { opensDoor } from "./doors";
import { readCallPerson } from "./open-call";

const MAX_SAID = 1000;

const turnSchema = z.object({
  misses: z.enum(PRACTICE_MISSES).optional(),
  mood: z.enum(PRACTICE_MOODS),
  reason: z.enum(PRACTICE_REASONS),
  reveal: z.enum(["all", "none", "part"]),
}) satisfies z.ZodType<PracticeTurn>;

const said = z
  .string()
  .trim()
  .transform((words) => words.slice(0, MAX_SAID));

const callLineInput = z.strictObject({
  company: z.string().min(1),
  connectionId: uuidSchema(),
  requestId: uuidSchema(),
  runId: uuidSchema(),
});

export const heardCallLineInput = callLineInput.extend({
  /** What the other person said to the line before, as the call wrote it down. */
  answered: said,
  /** The rest of the line before it, which they stopped in the middle of. */
  goesOn: z.boolean().default(false),
  text: said,
});

export const callDoorInput = callLineInput.extend({
  /** The words they started this answer with, by themselves. */
  started: said,
});

/** Keeps what the other person said on a call, after the line it answers. Theirs are words, never marks. */
const saveSaidOnCall = defineOwnChange({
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
  goalsDone: boolean[];
  /** They leave, once they said their last words. */
  leaves: boolean;
  /** The voice's note for whatever comes next. */
  note: string;
  /** Our rules let them say something only the server has: a yes, a goodbye or what they hid. */
  opensDoor: boolean;
};

/** The person ended a call: what the other person said last is kept with the rest. */
export function keepLastSaid({
  answered,
  company,
  runId,
}: {
  answered: string;
  company: string;
  runId: string;
}): Promise<TeamsAnswer<{ isSaved: boolean }>> {
  return runOwn({
    capability: saveSaidOnCall,
    company,
    sent: { runId, words: said.parse(answered) },
  });
}

/** Whoever is on this connection of this call right now. */
async function findCaller({
  company,
  connectionId,
  runId,
}: {
  company: string;
  connectionId: string;
  runId: string;
}): Promise<TeamsAnswer<unknown>> {
  const person = await runOwn({ capability: readCallPerson, company, sent: { runId } });

  if (person.status !== "ready") {
    return person;
  }

  const { userId } = person.data;
  return (await markLiveCallActive({ connectionId, ownerId: runId, userId })) ? person : NOT_FOUND;
}

/** One line said on a call: marked and weighed as in the chat, while the voice already answers it. */
export async function hearCallLine({
  answered,
  company,
  connectionId,
  goesOn,
  requestId,
  runId,
  text,
}: z.output<typeof heardCallLineInput>): Promise<TeamsAnswer<HeardOnCall>> {
  const person = await findCaller({ company, connectionId, runId });

  if (person.status !== "ready") {
    return person;
  }

  const saved = await runOwn({
    capability: saveSaidOnCall,
    company,
    sent: { runId, words: answered },
  });

  if (saved.status !== "ready") {
    return saved;
  }

  const heard = await hearLine({ company, goesOn, requestId, runId, text });

  if (heard.status !== "ready") {
    return heard;
  }

  const { danger, goalsDone, leaves, turn } = heard.data;

  return {
    data: {
      danger,
      goalsDone,
      leaves: leaves !== null,
      note: getMoodNote(turn.mood),
      opensDoor: heard.data.opensDoor,
    },
    status: "ready",
  };
}

/** Shown while nobody knows what they started with. */
const NOTHING_YET = "…";

/**
 * Takes the words a line's answer goes on with, so they're paid for once however many ask: kept from then on
 * is what they started with, and `keepDoorWords` adds the rest.
 */
const claimCallDoor = defineOwnChange({
  input: z.strictObject({ requestId: uuidSchema(), runId: uuidSchema(), started: z.string() }),
  name: "claimCallDoor",
  output: z.object({ kept: z.string().nullable(), turn: turnSchema }),
  run: async ({ db }, { requestId, runId, started }) => {
    const { lines, page, run } = await lockRun(db, runId);
    const index = lines.findIndex((line) => line.requestId === requestId);
    const line = lines[index];
    const answered = lines[index + 1];

    if (run.channel !== "phone" || !line?.heard) {
      return notThere();
    }

    const state = lastState(playRun({ lines: lines.slice(0, index + 1), page }));

    if (!opensDoor({ heard: line.heard, state })) {
      return notThere();
    }

    const start = started || NOTHING_YET;

    if (answered) {
      return answered.words === start ? refuse("busy") : { kept: answered.words, turn: state.turn };
    }

    await db.practiceLine.create({
      data: { mood: run.mood, position: line.position + 1, runId, side: "other", words: start },
    });

    return { kept: null, turn: state.turn };
  },
});

const keepDoorWords = defineOwnChange({
  input: z.strictObject({ requestId: uuidSchema(), runId: uuidSchema(), words: z.string().min(1) }),
  name: "keepDoorWords",
  output: z.object({ isKept: z.boolean() }),
  run: async ({ db }, { requestId, runId, words }) => {
    const { lines } = await lockRun(db, runId);
    const index = lines.findIndex((line) => line.requestId === requestId);
    const answered = lines[index + 1];

    // Whoever went on meanwhile has their line whole, under another request, and these words go with neither.
    if (index === -1 || answered?.side !== "other") {
      return notThere();
    }

    const { count } = await db.practiceLine.updateMany({
      data: { words },
      where: { id: answered.id },
    });

    return { isKept: count > 0 };
  },
});

async function writeDoorWords({
  company,
  requestId,
  runId,
  started,
  turn,
}: Omit<z.output<typeof callDoorInput>, "connectionId"> & { turn: PracticeTurn }): Promise<
  TeamsAnswer<string>
> {
  const read = await runOwn({ capability: readPracticeForModel, company, sent: { runId } });

  if (read.status !== "ready") {
    return read;
  }

  const { holdId, lines, page, userId } = read.data;
  const index = lines.findIndex((line) => line.requestId === requestId);
  const { hides, person, story, wants } = page.scene;

  const { data } = await writePracticeLine({
    analytics: { contentScope: "personal", distinctId: userId, holdId: holdId ?? undefined },
    channel: "phone",
    language: page.language,
    said: [
      ...lines.slice(0, index + 1).filter(({ isDropped }) => !isDropped),
      ...(started ? [{ side: "other" as const, words: started }] : []),
    ],
    speaker: { hides, person, story, wants },
    turn,
  });

  const words = data.words.replaceAll("\n", " ");

  const kept = await runOwn({
    capability: keepDoorWords,
    company,
    sent: { requestId, runId, words: `${started} ${words}`.trim() },
  });

  return kept.status === "ready" ? { data: words, status: "ready" } : kept;
}

/** What was kept for this line already, without the words the voice started with. */
function withoutStart(words: string, started: string): string {
  return words.startsWith(started) ? words.slice(started.length).trim() : words;
}

/**
 * What the other person says once a door opened, going on from the words the voice started with. Written
 * once: the same line asked again gets the same words.
 */
export async function openCallDoor({
  connectionId,
  ...door
}: z.output<typeof callDoorInput>): Promise<TeamsAnswer<{ note: string }>> {
  const { company, requestId, runId, started } = door;
  const person = await findCaller({ company, connectionId, runId });

  if (person.status !== "ready") {
    return person;
  }

  const claimed = await runOwn({
    capability: claimCallDoor,
    company,
    sent: { requestId, runId, started },
  });

  if (claimed.status !== "ready") {
    return claimed;
  }

  const { kept, turn } = claimed.data;

  const written =
    kept === null
      ? await writeDoorWords({ ...door, turn })
      : ({ data: withoutStart(kept, started), status: "ready" } as const);

  return written.status === "ready"
    ? { data: { note: getDoorNote({ mood: turn.mood, words: written.data }) }, status: "ready" }
    : written;
}
