import { MS_PER_SECOND } from "@zoonk/utils/date";
import {
  type LiveCall,
  type LiveCallCue,
  type LiveCallScript,
  type LiveCallUsage,
  NodeWebSocket,
  waitFor,
} from "./live-call";

/** The unconstrained server endpoint: our server holds the key and sends the setup itself. */
const GEMINI_LIVE_URL =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";

/** Gemini Live takes 16 kHz input, where GPT-Live takes 24 kHz. */
const SAMPLE_RATE = 16_000;
const CHUNK_MS = 100;
const BYTES_PER_SAMPLE = 2;
const SILENCE = Buffer.alloc((SAMPLE_RATE * BYTES_PER_SAMPLE * CHUNK_MS) / MS_PER_SECOND);
const START_TIMEOUT_MS = 20_000;
const REPLY_TIMEOUT_MS = 20_000;
const TOKENS_PER_MILLION = 1_000_000;

/** Google's paid-tier prices for gemini-4-live, dollars per million tokens (checked 2 Dec 2026). */
const PRICES = { audioIn: 3, audioOut: 12, textIn: 0.75, textOut: 4.5 };

/**
 * One locale voice per target language, as production keeps one voice per language: Gemini's
 * catalog has native speakers of each variety, where GPT-Live's voices are English.
 */
const VOICES: Record<string, { languageCode: string; voice: string }> = {
  en: { languageCode: "en-US", voice: "callirrhoe" },
  es: { languageCode: "es-ES", voice: "es-es-assistant-4" },
  "es-AR": { languageCode: "es-AR", voice: "es-419-assistant-7" },
  "es-MX": { languageCode: "es-MX", voice: "es-419-assistant-9" },
  pt: { languageCode: "pt-BR", voice: "pt-br-assistant-5" },
  "pt-PT": { languageCode: "pt-PT", voice: "pt-pt-assistant-1" },
};

function getVoice({
  targetLanguage,
  targetRegion,
}: {
  targetLanguage: string;
  targetRegion?: string | null;
}) {
  const voice =
    VOICES[`${targetLanguage}-${targetRegion ?? ""}`] ?? VOICES[targetLanguage] ?? VOICES.en;

  if (!voice) {
    throw new Error(`No Gemini Live voice for ${targetLanguage}.`);
  }

  return voice;
}

type TokenDetail = { modality?: string; tokenCount?: number };

type UsageMetadata = {
  promptTokenCount?: number;
  responseTokenCount?: number;
  thoughtsTokenCount?: number;
  promptTokensDetails?: TokenDetail[];
  responseTokensDetails?: TokenDetail[];
};

type ServerMessage = {
  setupComplete?: unknown;
  goAway?: unknown;
  serverContent?: {
    modelTurn?: { parts?: { inlineData?: { data?: string } }[] };
    outputTranscription?: { text?: string };
    turnComplete?: boolean;
    interrupted?: boolean;
  };
  usageMetadata?: UsageMetadata;
};

/** Every turn bills the whole context again, so the call's tokens are the sum over its turns. */
export type GeminiTokens = {
  audioIn: number;
  audioOut: number;
  textIn: number;
  textOut: number;
  thoughts: number;
};

type CallState = {
  character: string;
  heardUpTo: number;
  lastCharacterAt: number;
  firstTextAt: number;
  /** Model content arrived and its `turnComplete` hasn't yet. */
  responding: boolean;
  failure: Error | null;
  closed: boolean;
  started: boolean;
  tokens: GeminiTokens;
};

function countModality(details: TokenDetail[] | undefined, modality: string): number {
  return (details ?? [])
    .filter((detail) => detail.modality?.toUpperCase() === modality)
    .reduce((total, detail) => total + (detail.tokenCount ?? 0), 0);
}

function addUsage(tokens: GeminiTokens, usage: UsageMetadata): GeminiTokens {
  const audioIn = countModality(usage.promptTokensDetails, "AUDIO");
  const audioOut = countModality(usage.responseTokensDetails, "AUDIO");

  return {
    audioIn: tokens.audioIn + audioIn,
    audioOut: tokens.audioOut + audioOut,
    // What isn't audio (text, and any count the details leave out) is billed at the text rate.
    textIn: tokens.textIn + (usage.promptTokenCount ?? 0) - audioIn,
    textOut: tokens.textOut + (usage.responseTokenCount ?? 0) - audioOut,
    thoughts: tokens.thoughts + (usage.thoughtsTokenCount ?? 0),
  };
}

export function priceGeminiTokens(tokens: GeminiTokens): number {
  return (
    (tokens.audioIn * PRICES.audioIn +
      tokens.textIn * PRICES.textIn +
      tokens.audioOut * PRICES.audioOut +
      (tokens.textOut + tokens.thoughts) * PRICES.textOut) /
    TOKENS_PER_MILLION
  );
}

/**
 * The eval prices a run from one input and one output rate (the text rates, as AI Gateway lists
 * Gemini Live models), so audio tokens count at their price ratio to text.
 */
function toTextRateTokens(
  tokens: GeminiTokens,
): Pick<LiveCallUsage, "inputTokens" | "outputTokens"> {
  return {
    inputTokens: Math.round(tokens.textIn + (tokens.audioIn * PRICES.audioIn) / PRICES.textIn),
    outputTokens: Math.round(
      tokens.textOut + tokens.thoughts + (tokens.audioOut * PRICES.audioOut) / PRICES.textOut,
    ),
  };
}

function onMessage(message: ServerMessage, state: CallState) {
  if (message.setupComplete) {
    state.started = true;
  }

  const content = message.serverContent;
  const now = Date.now();

  if (content?.modelTurn?.parts?.some((part) => part.inlineData?.data)) {
    state.responding = true;
  }

  const text = content?.outputTranscription?.text;

  if (text) {
    state.character += text;
    state.lastCharacterAt = now;
    state.firstTextAt ||= now;
  }

  if (content?.turnComplete || content?.interrupted) {
    state.responding = false;
  }

  if (message.usageMetadata) {
    state.tokens = addUsage(state.tokens, message.usageMetadata);
  }

  if (message.goAway) {
    state.failure = new Error("Gemini Live is about to end the session (goAway).");
  }
}

/**
 * GPT-Live's call design mapped onto Gemini Live, which has no channels and no delegation:
 * - production instructions: the setup's system instruction;
 * - a commentary cue (the opening, a typed reply, goodbye): a user turn that completes, which
 *   starts the character's reply as GPT-Live's commentary does;
 * - a thinking note (objective progress): a user turn that doesn't complete, sent before the
 *   learner's line so it's in context when the character answers; it starts no reply of its own;
 * - client delegation and its "nothing to look up" reply: no tools, so nothing to delegate;
 * - `store: false`: no setting; the paid tier's terms cover retention;
 * - hanging up: the server closes its socket, since Gemini has no hang-up call.
 * Silence streams in at real-time pace as a quiet microphone. Proactive audio is always on.
 */
export async function openGeminiLiveCall({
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
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;

  if (!apiKey) {
    throw new Error("GOOGLE_GENERATIVE_AI_API_KEY is required for Gemini Live.");
  }

  const socket = new NodeWebSocket(GEMINI_LIVE_URL, { headers: { "x-goog-api-key": apiKey } });
  socket.binaryType = "arraybuffer";
  const openedAt = Date.now();

  const state: CallState = {
    character: "",
    closed: false,
    failure: null,
    firstTextAt: 0,
    heardUpTo: 0,
    lastCharacterAt: 0,
    responding: false,
    started: false,
    tokens: { audioIn: 0, audioOut: 0, textIn: 0, textOut: 0, thoughts: 0 },
  };

  const sendJson = (message: unknown) => {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
    }
  };

  const sendCue = (cue: LiveCallCue) =>
    sendJson({
      clientContent: {
        turnComplete: cue.channel !== "thinking",
        turns: [{ parts: [{ text: cue.text }], role: "user" }],
      },
    });

  socket.addEventListener("message", (message) => {
    const text =
      typeof message.data === "string"
        ? message.data
        : Buffer.from(message.data as ArrayBuffer).toString("utf8");

    onMessage(JSON.parse(text) as ServerMessage, state);
  });

  socket.addEventListener("close", (event) => {
    state.closed = true;
    state.failure ??= new Error(`The Gemini Live socket closed: ${event.code} ${event.reason}`);
  });

  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve());
    socket.addEventListener("error", () => reject(new Error("The Gemini Live socket failed.")));
  });

  const { languageCode, voice } = getVoice({ targetLanguage, targetRegion });

  sendJson({
    setup: {
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { languageCode, voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
      },
      model: `models/${modelId.replace(/^google\//u, "")}`,
      outputAudioTranscription: {},
      systemInstruction: { parts: [{ text: instructions }] },
    },
  });

  const microphone = setInterval(
    () =>
      sendJson({
        realtimeInput: {
          audio: { data: SILENCE.toString("base64"), mimeType: `audio/pcm;rate=${SAMPLE_RATE}` },
        },
      }),
    CHUNK_MS,
  );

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
    clearInterval(microphone);
    socket.close();
    await waitFor(() => state.closed, Date.now() + 2000);

    return {
      ...toTextRateTokens(state.tokens),
      geminiTokens: state.tokens,
      seconds: Math.round((Date.now() - openedAt) / MS_PER_SECOND),
      usd: priceGeminiTokens(state.tokens),
    };
  };

  const started = await waitFor(
    () => state.started || state.failure !== null,
    Date.now() + START_TIMEOUT_MS,
  );

  if (!started || state.failure) {
    await close();
    throw state.failure ?? new Error("Gemini Live didn't start the session.");
  }

  return {
    close,
    exchange: async (cue, note) => {
      await waitFor(() => {
        check();
        return isQuiet();
      }, Date.now() + REPLY_TIMEOUT_MS);

      const before = takeHeard();
      state.firstTextAt = 0;
      const sentAt = Date.now();

      if (note) {
        sendCue(note);
      }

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
      };
    },
  };
}
