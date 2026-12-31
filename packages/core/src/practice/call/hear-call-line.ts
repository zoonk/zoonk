import "server-only";
import { type PracticeDanger } from "@zoonk/ai/tasks/practice/practice-marks";
import { type PracticeMoodName, type PracticeTurn } from "@zoonk/ai/tasks/practice/practice-turn";
import { getDoorNote, getMoodNote } from "@zoonk/ai/tasks/practice/speak-on-call";
import { writePracticeLine } from "@zoonk/ai/tasks/practice/write-practice-line";
import { tables } from "@zoonk/db";
import { toError, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../../teams/access/define-teams-capability";
import { type TeamsAnswer, notThere } from "../../teams/access/teams-answer";
import { runOwn } from "../_utils/run-own";
import { type HeardPractice, claimLine, findLine, hearClaimed } from "../hear-line";
import { lastState, lockRun, playRun } from "../practice-run";
import { type PracticeForModel } from "../see-run";
import { isSameTurn, listLikelyTurns } from "./likely-turns";
import { saveSaid } from "./save-said";

const MAX_SAID = 1000;

const said = z
  .string()
  .trim()
  .transform((words) => words.slice(0, MAX_SAID));

export const heardCallLineInput = z.strictObject({
  answered: said,
  company: z.string().min(1),
  connectionId: uuidSchema(),
  goesOn: z.boolean().default(false),
  requestId: uuidSchema(),
  runId: uuidSchema(),
  text: said,
});

const saveSaidOnCall = defineOwnChange({
  input: z.strictObject({ runId: uuidSchema(), words: z.string() }),
  name: "saveSaidOnCall",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ db }, { runId, words }) => {
    const open = await lockRun(db, runId);

    if (open.run.channel !== "phone") {
      return notThere();
    }

    await saveSaid({ db, open, words });
    return { runId };
  },
});

export function keepLastSaid({
  answered,
  company,
  runId,
}: {
  answered: string;
  company: string;
  runId: string;
}): Promise<TeamsAnswer<{ runId: string }>> {
  return runOwn({
    capability: saveSaidOnCall,
    company,
    sent: { runId, words: said.parse(answered) },
  });
}

/** So a review has them though the browser goes away before it says what it heard. */
const keepGivenWords = defineOwnChange({
  input: z.strictObject({ requestId: uuidSchema(), runId: uuidSchema(), words: z.string().min(1) }),
  name: "keepGivenWords",
  output: z.object({ isKept: z.boolean() }),
  run: async ({ db }, { requestId, runId, words }) => {
    const { lines, run } = await lockRun(db, runId);
    const last = lines.at(-1);

    // Whoever went on meanwhile never heard them.
    if (last?.requestId !== requestId) {
      return { isKept: false };
    }

    await db
      .insert(tables.practiceLines)
      .values({ mood: run.mood, position: last.position + 1, runId, side: "other", words });

    return { isKept: true };
  },
});

type Writing = { turn: PracticeTurn; words: Promise<string | null> };

/** Null when it fails: they go on by themselves in their mood, and leave all the same if our rules said so. */
async function writeWords({
  practice,
  requestId,
  turn,
}: {
  practice: PracticeForModel;
  requestId: string;
  turn: PracticeTurn;
}): Promise<string | null> {
  const { holdId, page, userId } = practice;
  const { hides, person, story, wants } = page.scene;
  const { before, words } = findLine(practice, requestId);

  try {
    const { data } = await writePracticeLine({
      analytics: { contentScope: "personal", distinctId: userId, holdId: holdId ?? undefined },
      channel: "phone",
      language: page.language,
      said: [...before, { side: "person", words }],
      speaker: { hides, person, story, wants },
      turn,
    });

    return data.words.replaceAll("\n", " ");
  } catch (error) {
    reportFailure("Failed to write what they say on a practice call", {
      error: withoutPayload(toError(error)),
      key: "practice",
    });

    return null;
  }
}

function writeAhead(practice: PracticeForModel, requestId: string): Writing[] {
  const { before, words } = findLine(practice, requestId);

  return words === ""
    ? []
    : listLikelyTurns(lastState(playRun({ ...practice, lines: before }))).map((turn) => ({
        turn,
        words: writeWords({ practice, requestId, turn }),
      }));
}

/** What a line sent again was answered the first time. */
function findGiven({ lines }: PracticeForModel, requestId: string): string | null {
  const answered = lines[lines.findIndex((line) => line.requestId === requestId) + 1];
  return answered?.side === "other" ? answered.words : null;
}

type HeardOnCall = {
  danger: PracticeDanger | null;
  /** What they say next, when our rules opened a door: a yes, a goodbye, what they hid or a doubt. */
  goOn: string | null;
  leaves: boolean;
  /** For their face, and nothing of why. */
  mood: PracticeMoodName;
  note: string;
};

/** Our server has the line. */
export type HearingCallLine = {
  answer: Promise<TeamsAnswer<HeardOnCall>>;
  /** Settles once everything the line started is over and kept, or fails with it. Whoever answers waits for this too. */
  over: Promise<unknown>;
};

function toHeard({ danger, leaves, turn }: HeardPractice, words: string | null) {
  return {
    danger,
    goOn: words === null ? null : getDoorNote({ mood: turn.mood, words }),
    leaves: leaves !== null,
    mood: turn.mood,
    note: getMoodNote(turn.mood),
  };
}

/**
 * While a model marks the line, our writer writes what they'd say after the marks it may well get. Our rules
 * then pick one of those or have it write another, and what they didn't pick never leaves here.
 */
export async function hearCallLine({
  answered,
  connectionId,
  ...sent
}: z.output<typeof heardCallLineInput>): Promise<TeamsAnswer<HearingCallLine>> {
  const { company, requestId, runId } = sent;
  const claiming = await claimLine({ ...sent, call: { answered, connectionId } });

  if (claiming.status !== "ready") {
    return claiming;
  }

  const claimed = claiming.data;
  const { needsMarks, practice } = claimed;
  const ahead = needsMarks ? writeAhead(practice, requestId) : [];
  const hearing = hearClaimed({ claimed, company, requestId, runId });

  const findWords = ({
    opensDoor,
    turn,
  }: HeardPractice): Promise<string | null> | string | null => {
    if (!needsMarks || !opensDoor) {
      return opensDoor ? findGiven(practice, requestId) : null;
    }

    return (
      ahead.find((written) => isSameTurn(written.turn, turn))?.words ??
      writeWords({ practice, requestId, turn })
    );
  };

  const finding = hearing.then(async (heard) =>
    heard.status === "ready" ? { heard: heard.data, words: await findWords(heard.data) } : heard,
  );

  const keep = async () => {
    const found = await finding;

    if ("words" in found && found.words !== null && needsMarks) {
      await runOwn({
        capability: keepGivenWords,
        company,
        sent: { requestId, runId, words: found.words },
      });
    }
  };

  return {
    data: {
      answer: finding.then((found) =>
        "words" in found ? { data: toHeard(found.heard, found.words), status: "ready" } : found,
      ),
      over: Promise.all([keep(), ...ahead.map(({ words }) => words)]),
    },
    status: "ready",
  };
}
