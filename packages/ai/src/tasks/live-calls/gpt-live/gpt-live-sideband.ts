import "server-only";
import { getNumber, getString } from "@zoonk/utils/json";
import { openGptLiveSideband } from "./gpt-live-api";
import { isGptLiveSessionOn } from "./gpt-live-session";

/** A piece of what one side said, timed from the session's start. */
export type HeardSpeech = {
  endMs: number;
  speaker: "character" | "learner";
  startMs: number;
  text: string;
};

const SPEAKERS: Record<string, HeardSpeech["speaker"]> = {
  "session.input_transcript.delta": "learner",
  "session.output_transcript.delta": "character",
};

function readSpeech(event: unknown): HeardSpeech | null {
  const speaker = SPEAKERS[getString(event, "type") ?? ""];
  const text = getString(event, "delta");

  return speaker && text
    ? {
        endMs: getNumber(event, "end_ms") ?? 0,
        speaker,
        startMs: getNumber(event, "start_ms") ?? 0,
        text,
      }
    : null;
}

/**
 * Hears a session our server opened, from OpenAI itself, until it closes. It misses what was said
 * more than 3 seconds before it joins, and joining again repeats the last 3. Rejects when the line
 * drops while the session goes on.
 */
export async function listenToGptLiveSession({
  onJoin,
  onSpeech,
  sessionId,
  signal,
}: {
  onJoin: () => void;
  onSpeech: (speech: HeardSpeech) => void;
  sessionId: string;
  /** Leaves the session to go on alone. */
  signal: AbortSignal;
}): Promise<void> {
  const socket = openGptLiveSideband(sessionId);
  const closed = Promise.withResolvers<null>();

  const onDropped = async () => {
    if (await isGptLiveSessionOn(sessionId)) {
      throw new Error("The line to a GPT-Live session dropped while it was on.");
    }

    return null;
  };

  socket.addEventListener("open", onJoin);

  socket.addEventListener("message", ({ data }: MessageEvent<string>) => {
    const event: unknown = JSON.parse(data);
    const speech = readSpeech(event);

    if (speech) {
      onSpeech(speech);
    } else if (getString(event, "type") === "session.closed") {
      closed.resolve(null);
    }
  });

  socket.addEventListener("close", () => closed.resolve(onDropped()));
  signal.addEventListener("abort", () => closed.resolve(null), { once: true });

  try {
    await closed.promise;
  } finally {
    socket.close();
  }
}
