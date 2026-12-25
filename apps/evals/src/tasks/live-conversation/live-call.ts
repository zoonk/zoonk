import { directOpenAI } from "@zoonk/ai/direct-providers";
import { type LanguageConversationSetup } from "@zoonk/core/language/conversations/conversation-contract";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type Experimental_RealtimeServerEvent as RealtimeServerEvent } from "ai";

export type LiveCallScript = LanguageConversationSetup["script"];
export type LiveCallCue = LiveCallScript["cues"]["opening"];

export const SAMPLE_RATE = 24_000;
export const CHUNK_MS = 100;
export const BYTES_PER_SAMPLE = 2;
export const SILENCE = Buffer.alloc((SAMPLE_RATE * BYTES_PER_SAMPLE * CHUNK_MS) / MS_PER_SECOND);
const START_TIMEOUT_MS = 20_000;
const REPLY_TIMEOUT_MS = 20_000;
const CLOSE_TIMEOUT_MS = 5000;

/** GPT-Live asks a backend for help, even without one. */
const NOTHING_TO_LOOK_UP = "Nothing to look up: answer from your role and your notes.";
const POLL_MS = 100;

/** Node's WebSocket (undici) sends headers on the upgrade; the DOM types this app compiles with omit them. */
export const NodeWebSocket = WebSocket as unknown as new (
  url: string,
  init: { headers: Record<string, string> },
) => WebSocket;

type CallState = {
  character: string;
  heardUpTo: number;
  lastCharacterAt: number;
  firstTextAt: number;
  failure: Error | null;
  seconds: number;
  closed: boolean;
  started: boolean;
};

type ExchangeState = Pick<
  CallState,
  "character" | "failure" | "firstTextAt" | "heardUpTo" | "lastCharacterAt"
> & { responding?: boolean };

/**
 * What the character said before the cue went out (more of its last turn, while the learner was
 * writing) and after it, once it fell quiet.
 */
type LiveExchange = {
  before: string;
  reply: string;
  /**
   * From the cue to the reply's first transcript. Not its first audio: GPT-Live's audio of the
   * last reply may still be streaming when the cue goes out.
   */
  firstTextMs: number | null;
  sentAt: number;
};

/** GPT-Live bills seconds; Gemini Live bills tokens, priced at text rates in `inputTokens`. */
export type LiveCallUsage = { seconds: number; inputTokens: number; outputTokens: number };

export type LiveCall = {
  exchange: (cue: LiveCallCue) => Promise<LiveExchange>;
  close: () => Promise<LiveCallUsage>;
};

function sleep(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function waitFor(condition: () => boolean, deadline: number): Promise<boolean> {
  if (condition()) {
    return true;
  }

  if (Date.now() > deadline) {
    return false;
  }

  await sleep(POLL_MS);
  return waitFor(condition, deadline);
}

/** Hangs up and throws when the session doesn't start in time. */
export async function waitForStart({
  close,
  didNotStart,
  state,
}: {
  close: LiveCall["close"];
  didNotStart: string;
  state: Pick<CallState, "failure" | "started">;
}) {
  const started = await waitFor(
    () => state.started || state.failure !== null,
    Date.now() + START_TIMEOUT_MS,
  );

  if (!started || state.failure) {
    await close();
    throw state.failure ?? new Error(didNotStart);
  }
}

export function createExchange({
  script,
  sendCue,
  state,
}: {
  script: LiveCallScript;
  sendCue: (cue: LiveCallCue) => void;
  state: ExchangeState;
}): LiveCall["exchange"] {
  const check = () => {
    if (state.failure) {
      throw state.failure;
    }
  };

  const isQuiet = () =>
    !state.responding && Date.now() - state.lastCharacterAt >= script.timing.characterQuietMs;

  const takeHeard = () => {
    const heard = state.character.slice(state.heardUpTo).trim();
    state.heardUpTo = state.character.length;
    return heard;
  };

  return async (cue) => {
    await waitFor(() => {
      check();
      return isQuiet();
    }, Date.now() + REPLY_TIMEOUT_MS);

    const before = takeHeard();
    state.firstTextAt = 0;
    const sentAt = Date.now();
    sendCue(cue);

    await waitFor(() => {
      check();
      return state.lastCharacterAt > sentAt && isQuiet();
    }, sentAt + REPLY_TIMEOUT_MS);

    check();

    return {
      before,
      firstTextMs: state.firstTextAt ? state.firstTextAt - sentAt : null,
      reply: takeHeard(),
      sentAt,
    };
  };
}

function onEvent({
  event,
  send,
  state,
}: {
  event: RealtimeServerEvent;
  send: (cue: LiveCallCue, delegationId: string | null) => void;
  state: CallState;
}) {
  if (event.type === "session-started") {
    state.started = true;
  }

  if (event.type === "transcript-fragment" && event.speaker === "assistant") {
    state.character += event.delta;
    state.lastCharacterAt = Date.now();
    state.firstTextAt ||= state.lastCharacterAt;
  }

  if (event.type === "delegation-created") {
    send(NOTHING_TO_LOOK_UP, event.delegationId);
  }

  if (event.type === "session-usage" || event.type === "session-closed") {
    state.seconds = event.usage.seconds;
    state.closed ||= event.type === "session-closed";
  }

  if (event.type === "error") {
    state.failure = new Error(`GPT-Live error: ${event.code ?? ""} ${event.message}`);
  }
}

/**
 * GPT-Live as the app runs it: the production instructions, the opening cue as the session's
 * developer greeting and client delegation, over the server WebSocket instead of the browser's
 * WebRTC. Silence streams in at real-time pace, as from a quiet microphone, since the model only
 * moves on while input audio arrives.
 */
export async function openLiveCall({
  instructions,
  modelId,
  script,
  targetLanguage,
}: {
  instructions: string;
  modelId: string;
  script: LiveCallScript;
  targetLanguage: string;
  targetRegion?: string | null;
}): Promise<LiveCall> {
  const model = directOpenAI.experimental_realtime(modelId.replace(/^openai\//u, ""), {
    api: "live",
  });

  const { headers, url } = await model.getServerWebSocketConfig();
  const parse = model.createServerEventParser();
  const socket = new NodeWebSocket(url, { headers });

  const state: CallState = {
    character: "",
    closed: false,
    failure: null,
    firstTextAt: 0,
    heardUpTo: 0,
    lastCharacterAt: 0,
    seconds: 0,
    started: false,
  };

  const sendEvent = (event: Parameters<typeof model.serializeClientEvent>[0]) => {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(model.serializeClientEvent(event)));
    }
  };

  const send = (cue: LiveCallCue, delegationId: string | null) =>
    sendEvent({
      content: cue,
      delegationId,
      providerOptions: { openai: { channel: delegationId ? "thinking" : "commentary" } },
      type: "context-append",
    });

  socket.addEventListener("message", (message) => {
    for (const event of parse(JSON.parse(String(message.data)))) {
      onEvent({ event, send, state });
    }
  });

  socket.addEventListener("close", (event) => {
    state.closed = true;
    state.failure ??= new Error(`The GPT-Live socket closed: ${event.code} ${event.reason}`);
  });

  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve());
    socket.addEventListener("error", () => reject(new Error("The GPT-Live socket failed.")));
  });

  sendEvent({
    config: {
      instructions,
      providerOptions: {
        openai: {
          delegation: { type: "client" },
          input: [
            {
              content: [{ text: script.cues.opening, type: "input_text" }],
              role: "developer",
              type: "message",
            },
          ],
          store: false,
        },
      },
      voice: targetLanguage === "pt" ? "bossa" : "marin",
    },
    type: "session-start",
  });

  const microphone = setInterval(
    () => sendEvent({ audio: SILENCE.toString("base64"), type: "input-audio-append" }),
    CHUNK_MS,
  );

  const close = async () => {
    clearInterval(microphone);
    sendEvent({ type: "session-close" });
    await waitFor(() => state.closed, Date.now() + CLOSE_TIMEOUT_MS);
    socket.close();
    return { inputTokens: 0, outputTokens: 0, seconds: state.seconds };
  };

  await waitForStart({ close, didNotStart: "GPT-Live didn't start the session.", state });
  return { close, exchange: createExchange({ script, sendCue: (cue) => send(cue, null), state }) };
}
