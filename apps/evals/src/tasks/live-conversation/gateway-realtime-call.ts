import { zoonkGateway } from "@zoonk/ai/gateway";
import { toLocalGatewayHeaders } from "@zoonk/ai/local-spend/local-gateway";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type Experimental_RealtimeServerEvent as RealtimeServerEvent } from "ai";
import { getGeminiLiveVoice } from "./gemini-live-call";
import {
  type LiveCall,
  type LiveCallCue,
  type LiveCallScript,
  type LiveCallUsage,
  NodeWebSocket,
  waitFor,
} from "./live-call";

const SAMPLE_RATE = 24_000;
const CHUNK_MS = 100;
const BYTES_PER_SAMPLE = 2;
const SILENCE = Buffer.alloc((SAMPLE_RATE * BYTES_PER_SAMPLE * CHUNK_MS) / MS_PER_SECOND);
const START_TIMEOUT_MS = 20_000;
const REPLY_TIMEOUT_MS = 20_000;

/**
 * What an audio token costs against a text token, from AI Gateway's list (21 Dec 2026). The eval
 * prices a run from one input and one output rate, the text ones. Duplex and Muse bill audio by the
 * second, so their audio tokens cost nothing more.
 */
const AUDIO_TOKEN_PRICE_RATIOS: Record<string, { input: number; output: number }> = {
  "google/gemini-live-1": { input: 3 / 0.75, output: 12 / 4.5 },
  "google/gemini-live-duplex-1": { input: 0, output: 0 },
  "meta/muse-realtime-voice-1.0": { input: 0, output: 0 },
};

export function runsOnGatewayRealtime(modelId: string): boolean {
  return modelId in AUDIO_TOKEN_PRICE_RATIOS;
}

type CallState = {
  character: string;
  closed: boolean;
  failure: Error | null;
  firstTextAt: number;
  heardUpTo: number;
  inputTokens: number;
  lastCharacterAt: number;
  outputTokens: number;
  /** The reply's audio is arriving and its `response-done` hasn't yet. */
  responding: boolean;
  started: boolean;
};

function addUsage({
  event,
  modelId,
  state,
}: {
  event: RealtimeServerEvent;
  modelId: string;
  state: CallState;
}) {
  const usage = event.type === "response-done" || event.type === "custom" ? event.usage : undefined;
  const ratios = AUDIO_TOKEN_PRICE_RATIOS[modelId];

  if (!usage || !ratios) {
    return;
  }

  const audioIn = usage.inputAudioTokens ?? 0;
  const audioOut = usage.outputAudioTokens ?? 0;

  state.inputTokens += (usage.inputTokens ?? 0) - audioIn + audioIn * ratios.input;
  state.outputTokens += (usage.outputTokens ?? 0) - audioOut + audioOut * ratios.output;
}

function onEvent(event: RealtimeServerEvent, state: CallState) {
  if (event.type === "session-created" || event.type === "session-updated") {
    state.started = true;
  }

  if (event.type === "audio-delta") {
    state.responding = true;
  }

  if (event.type === "audio-transcript-delta") {
    state.responding = true;
    state.character += event.delta;
    state.lastCharacterAt = Date.now();
    state.firstTextAt ||= state.lastCharacterAt;
  }

  if (event.type === "response-done") {
    state.responding = false;
  }

  if (event.type === "error") {
    state.failure = new Error(`Realtime error: ${event.code ?? ""} ${event.message}`);
  }
}

/**
 * A call on AI Gateway's normalized realtime route, which speaks one protocol for every maker. It
 * has no channels and no delegation: production's instructions are the session's, and each cue is a
 * message followed by a request to answer it. Silence streams in as from a quiet microphone.
 */
export async function openGatewayRealtimeCall({
  instructions,
  modelId,
  script,
  targetLanguage,
  targetRegion,
}: {
  instructions: string;
  modelId: string;
  script: LiveCallScript;
  targetLanguage: string;
  targetRegion?: string | null;
}): Promise<LiveCall> {
  const model = zoonkGateway.experimental_realtime(modelId, { api: "realtime" });
  const { headers, url } = await model.getServerWebSocketConfig();

  // A socket skips the gateway's fetch, so it takes the local budget's rules here.
  const socket = new NodeWebSocket(url, {
    headers: Object.fromEntries(toLocalGatewayHeaders(headers)),
  });

  const openedAt = Date.now();

  const state: CallState = {
    character: "",
    closed: false,
    failure: null,
    firstTextAt: 0,
    heardUpTo: 0,
    inputTokens: 0,
    lastCharacterAt: 0,
    outputTokens: 0,
    responding: false,
    started: false,
  };

  const sendEvent = (event: Parameters<typeof model.serializeClientEvent>[0]) => {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(model.serializeClientEvent(event)));
    }
  };

  const sendCue = (cue: LiveCallCue) => {
    // Muse closes the session on a text message and takes text only as a developer's note.
    sendEvent(
      modelId.startsWith("meta/")
        ? { content: cue.text, delegationId: null, type: "context-append" }
        : {
            item: { role: "user", text: cue.text, type: "text-message" },
            type: "conversation-item-create",
          },
    );

    sendEvent({ type: "response-create" });
  };

  socket.addEventListener("message", (message) => {
    const parsed: unknown = JSON.parse(String(message.data));
    const event = model.parseServerEvent(parsed);

    for (const item of [event].flat()) {
      onEvent(item, state);
      addUsage({ event: item, modelId, state });
    }
  });

  socket.addEventListener("close", (event) => {
    state.closed = true;
    state.failure ??= new Error(`The realtime socket closed: ${event.code} ${event.reason}`);
  });

  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve());
    socket.addEventListener("error", () => reject(new Error("The realtime socket failed.")));
  });

  sendEvent({
    config: {
      inputAudioFormat: { rate: SAMPLE_RATE, type: "audio/pcm" },
      instructions,
      outputAudioFormat: { rate: SAMPLE_RATE, type: "audio/pcm" },
      outputAudioTranscription: {},
      outputModalities: ["audio"],
      providerOptions: { gateway: { disallowPromptTraining: true } },
      ...(modelId.startsWith("google/") && {
        voice: getGeminiLiveVoice({ targetLanguage, targetRegion }).voice,
      }),
    },
    type: "session-update",
  });

  const microphone: { timer?: ReturnType<typeof setInterval> } = {};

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

  const close = async (): Promise<LiveCallUsage> => {
    clearInterval(microphone.timer);
    socket.close();
    await waitFor(() => state.closed, Date.now() + 2000);

    return {
      inputTokens: Math.round(state.inputTokens),
      outputTokens: Math.round(state.outputTokens),
      seconds: Math.round((Date.now() - openedAt) / MS_PER_SECOND),
    };
  };

  const started = await waitFor(
    () => state.started || state.failure !== null,
    Date.now() + START_TIMEOUT_MS,
  );

  if (!started || state.failure) {
    await close();
    throw state.failure ?? new Error("The realtime session didn't start.");
  }

  microphone.timer = setInterval(
    () => sendEvent({ audio: SILENCE.toString("base64"), type: "input-audio-append" }),
    CHUNK_MS,
  );

  return {
    close,
    exchange: async (cue) => {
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
    },
  };
}
