import "server-only";
import { type HeardCall, type SkillTest, db, eq, foundRow, sql, tables } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { sumOf } from "@zoonk/utils/number";
import { getLiveCallProvider } from "../language/conversations/_utils/live-call-providers";
import {
  MAX_CONVERSATION_TURNS,
  MAX_CONVERSATION_TURN_LENGTH,
} from "../language/conversations/conversation-turn-limits";

type Speech = HeardCall["speech"][number];
type Turn = Pick<Speech, "speaker" | "text">;

const SAVE_EVERY_MS = 3000;

/** A longer silence is a pause between turns or to think, not speaking. */
const LONGEST_STOP_MS = 1000;

/** The provider says a call is over a moment after its deadline hangs it up. */
const LAST_WORDS_MS = 30_000;

function saveHeard({
  call,
  connectionId,
  id,
}: {
  call: HeardCall;
  connectionId: string;
  id: string;
}) {
  const { heard } = tables.skillTests;

  return db
    .update(tables.skillTests)
    .set({
      heard: sql`jsonb_set(${heard}, ARRAY[${connectionId}::text], ${JSON.stringify(call)}::jsonb)`,
    })
    .where(eq(tables.skillTests.id, id));
}

/**
 * Keeps what a test's call says while it's on, heard from its provider. For trusted callers: a
 * workflow step, whose retry joins again and goes on from what's saved.
 */
export async function hearTestCall({ connectionId }: { connectionId: string }): Promise<void> {
  const connection = foundRow(
    await db.query.liveCallConnections.findFirst({ where: { id: connectionId } }),
  );

  const { conversationId, deadlineAt, liveModel, providerSessionId } = connection;
  const test = await db.query.skillTests.findFirst({ where: { conversationId } });
  const { listen } = getLiveCallProvider(liveModel);

  if (!test || !listen || !providerSessionId) {
    return;
  }

  const call = structuredClone(test.heard[connectionId]) ?? { speech: [], state: "joined" };
  const seen = new Set(call.speech.map((piece) => `${piece.speaker}:${piece.startMs}`));
  const saving = { at: 0, last: Promise.resolve() };

  const save = () => {
    saving.at = Date.now();

    saving.last = saving.last.then(async () => {
      await saveHeard({ call, connectionId, id: test.id });
    });
  };

  const { error } = await safeAsync(() =>
    listen({
      onJoin: () => {
        call.state = "joined";
        save();
      },
      onSpeech: (piece) => {
        const key = `${piece.speaker}:${piece.startMs}`;

        if (seen.has(key)) {
          return;
        }

        seen.add(key);
        call.speech.push(piece);

        if (Date.now() - saving.at > SAVE_EVERY_MS) {
          save();
        }
      },
      sessionId: providerSessionId,
      signal: AbortSignal.timeout(Math.max(0, deadlineAt.getTime() - Date.now()) + LAST_WORDS_MS),
    }),
  );

  call.state = error ? "lost" : "closed";
  save();
  await saving.last;

  if (error) {
    throw error;
  }
}

function addPiece(turns: Turn[], { speaker, text }: Speech): Turn[] {
  const last = turns.at(-1);

  return last && last.speaker === speaker
    ? [...turns.slice(0, -1), { speaker, text: last.text + text }]
    : [...turns, { speaker, text }];
}

/** Pieces have sound in them, so the short stops between somebody's words fall outside them. */
function speakingMs(pieces: readonly Speech[]): number {
  return sumOf(
    pieces.map(({ endMs, startMs }, index) => {
      const before = pieces[index - 1]?.endMs ?? startMs;
      const stop = startMs - before;
      return endMs - (stop > 0 && stop <= LONGEST_STOP_MS ? before : startMs);
    }),
  );
}

/** False for a call our line lost or never reached: it can't count, so it costs them nothing. */
export function wasHeard(heard: SkillTest["heard"], { id }: { id: string }): boolean {
  const call = heard[id];
  return call !== undefined && call.state !== "lost";
}

/** What was said over a test's calls, in order, and how long the learner spoke. */
export function readHeard(heard: SkillTest["heard"]) {
  // A connection's id starts with its time.
  const calls = Object.entries(heard)
    .filter(([id]) => wasHeard(heard, { id }))
    .toSorted(([one], [other]) => one.localeCompare(other));

  const speech = calls.map(([, call]) =>
    call.speech.toSorted((one, other) => one.startMs - other.startMs),
  );

  const turns = speech
    .flatMap((pieces) => pieces.reduce<Turn[]>((said, piece) => addPiece(said, piece), []))
    .map(({ speaker, text }) => ({
      speaker,
      text: text.trim().slice(0, MAX_CONVERSATION_TURN_LENGTH),
    }))
    .filter(({ text }) => text.length > 0)
    .slice(-MAX_CONVERSATION_TURNS);

  const spokenMs = sumOf(
    speech.map((pieces) => speakingMs(pieces.filter(({ speaker }) => speaker === "learner"))),
  );

  return { spokenSeconds: Math.round(spokenMs / MS_PER_SECOND), turns };
}
