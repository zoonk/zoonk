import "server-only";
import { getString } from "@zoonk/utils/json";
import { isTestEnvironment } from "../../_utils/is-test-environment";
import { checkLocalBudget } from "../../local-spend/local-budget";
import { isLocalRun } from "../../local-spend/local-gateway";
import { type LiveCallTurn, getLiveCallStartupInput } from "./_utils/live-call-startup-input";
import { LIVE_CONVERSATION_MODEL, type LiveConversationVoice } from "./live-conversation-models";

export { isLiveCallAvailable } from "./live-call-creation";

const REQUEST_TIMEOUT_MS = 15_000;
const CLOSE_TIMEOUT_MS = 15_000;
const TOKEN_LIFETIME_MS = 60_000;

const BAD_GATEWAY = 502;

/**
 * How long a silence ends the learner's turn. Measured (22 Dec 2026): Google's default talked over a
 * learner pausing a second inside a sentence, and 1.2 s didn't; in an exam's long turn 1.2 s cut in
 * at every pause to think, and 3 s waited through pauses of 2.5 s.
 */
const TURN_ENDS_AFTER_MS = { conversation: 1200, exam: 3000 };

function readField(answer: unknown, field: string): string {
  const value = getString(answer, field);

  if (!value) {
    throw new Error(`Google's Live call answer has no ${field}.`);
  }

  return value;
}

/**
 * Creates the session without connecting anyone, so nothing is said or billed until
 * `connectLiveCallSession`. Callers authorize and fence the reservation. `turns`, the call so far,
 * go as what each side said, never as instructions.
 */
export async function createLiveCallSession({
  instructions,
  pace,
  turns,
  voice,
}: {
  instructions: string;
  pace: "conversation" | "exam";
  turns: readonly LiveCallTurn[];
  voice: LiveConversationVoice;
}): Promise<string> {
  // Google answers directly, outside the local AI key's budget, so a call from a contributor's
  // machine starts only while that budget has something left.
  if (isLocalRun() && !isTestEnvironment()) {
    const overBudget = await checkLocalBudget({ needUsd: 0, unknown: true });

    if (overBudget) {
      throw new Error(overBudget);
    }
  }

  const { postLiveCall } = await import("./_utils/live-call-provider");
  const input = getLiveCallStartupInput(turns);

  const created = await postLiveCall({
    body: {
      generation_config: {
        audio_config: {
          end_of_speech_sensitivity: "low",
          silence_duration_ms: TURN_ENDS_AFTER_MS[pace],
        },
        speech_config: [voice],
      },
      model: LIVE_CONVERSATION_MODEL.replace(/^google\//u, ""),
      store: false,
      system_instruction: instructions,
      ...(input.length > 0 && { input, input_mode: "silent" }),
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  return readField(created, "id");
}

/** Resolves with the SDP answer. The token stays here, so the app can't connect again with it. */
export async function connectLiveCallSession({
  sdp,
  sessionId,
}: {
  sdp: string;
  sessionId: string;
}): Promise<string> {
  const { LiveCallProviderError, postLiveCall } = await import("./_utils/live-call-provider");
  const session = `/${encodeURIComponent(sessionId)}`;

  const minted = await postLiveCall({
    body: { expire_time: new Date(Date.now() + TOKEN_LIFETIME_MS).toISOString() },
    path: `${session}/auth_tokens`,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const token = readField(minted, "auth_token");

  const exchange = () =>
    postLiveCall({
      body: { offer_sdp: sdp },
      path: `${session}:webrtc`,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      token,
    });

  // Measured: Google answered about 1 in 36 exchanges with a 502, and a second one worked. A session
  // takes one connection, so both can't be live.
  const answer = await exchange().catch((error: unknown) => {
    if (error instanceof LiveCallProviderError && error.statusCode === BAD_GATEWAY) {
      return exchange();
    }

    throw error;
  });

  return readField(answer, "answer_sdp");
}

/** `held`: an app is still connected to it, and only that app can end it. */
export type LiveCallClosing = "ended" | "held";

const HELD = /another client is already connected/iu;
const ALREADY_ENDED = /already ended/iu;

function readClosing({
  error,
  type,
}: {
  error: string | null;
  type: string | null;
}): LiveCallClosing | "attached" | null {
  if (type === "interaction.connected") {
    return "attached";
  }

  if (type === "interaction.cancelled" || type === "interaction.completed") {
    return "ended";
  }

  if (type !== "error") {
    return null;
  }

  if (HELD.test(error ?? "")) {
    return "held";
  }

  if (ALREADY_ENDED.test(error ?? "")) {
    return "ended";
  }

  throw new Error(`Google couldn't say whether a Live call ended: ${error}`);
}

/**
 * Google can't hang a connected app up, and refuses a second connection, which says how the call
 * stands: over, still held by the app, or, once we're let in, abandoned, and then this ends it.
 * Measured: an app that vanished holds its call for about 49 s. Rejects when the answer is anything
 * else, so a call never counts as over without proof.
 */
export async function closeLiveCallSession(sessionId: string): Promise<LiveCallClosing> {
  const { openLiveCallSocket, readLiveCallEvents } = await import("./_utils/live-call-provider");
  const socket = openLiveCallSocket();
  socket.binaryType = "arraybuffer";

  const send = (event: Record<string, string>) => socket.send(JSON.stringify(event));
  const closed = Promise.withResolvers<LiveCallClosing>();

  const timeout = setTimeout(
    () => closed.reject(new Error("Google didn't say whether a Live call ended.")),
    CLOSE_TIMEOUT_MS,
  );

  const onMessage = ({ data }: MessageEvent<ArrayBuffer | string>) => {
    try {
      for (const event of readLiveCallEvents(data)) {
        const closing = readClosing(event);

        if (closing === "attached") {
          send({ event_type: "interaction.cancel" });
        } else if (closing) {
          closed.resolve(closing);
        }
      }
      // oxlint-disable-next-line zoonk/no-silent-catch -- It rejects the promise this function returns.
    } catch (error) {
      closed.reject(error);
    }
  };

  socket.addEventListener("open", () => send({ event_type: "interaction.connect", id: sessionId }));

  socket.addEventListener("message", onMessage);

  socket.addEventListener("close", ({ code, reason }) =>
    closed.reject(new Error(`Google closed the check on a Live call (${code} ${reason}).`)),
  );

  return closed.promise.finally(() => {
    clearTimeout(timeout);
    socket.close();
  });
}
