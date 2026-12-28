import { type ModelPricing } from "./gateway-prices";

const TOKENS_PER_MILLION = 1_000_000;

/**
 * Google bills speech by audio tokens (pricing page, checked 6 Oct 2026), but the AI SDK reports
 * speech in seconds of audio.
 */
const GEMINI_AUDIO_TOKENS_PER_SECOND = 25;

/** Dollars per million tokens. */
type GeminiSpeechPrice = { audio: number; text: number };

function geminiSpeech({ audio, text }: GeminiSpeechPrice): ModelPricing {
  return {
    input: text / TOKENS_PER_MILLION,
    output: 0,
    perSecond: (audio / TOKENS_PER_MILLION) * GEMINI_AUDIO_TOKENS_PER_SECOND,
  };
}

/** Azure's retail price list for fast transcription (4 Dec 2026), billed by the second. */
const AZURE_FAST_TRANSCRIPTION_USD_PER_HOUR = 0.36;
const SECONDS_PER_HOUR = 3600;

/** Models the gateway's list doesn't price, from the providers' pricing pages (6 Oct 2026). */
export const PRICE_OVERRIDES: Readonly<Record<string, ModelPricing>> = {
  "azure/fast-transcription": {
    input: 0,
    output: 0,
    perSecond: AZURE_FAST_TRANSCRIPTION_USD_PER_HOUR / SECONDS_PER_HOUR,
  },
  "google/gemini-2.5-flash-preview-tts": geminiSpeech({ audio: 10, text: 0.5 }),
  "google/gemini-3.8-flash-lite-tts": geminiSpeech({ audio: 6, text: 0.5 }),
  "google/gemini-3.8-flash-tts": geminiSpeech({ audio: 9, text: 0.5 }),
};

/** The day a model the gateway doesn't list came out, so the evals can tell it's the newer one. */
export const RELEASE_OVERRIDES: Readonly<Record<string, string>> = {
  "google/gemini-4-live": "2026-12-02",
};

/** Dollars per million tokens, and per million read from the cache. */
type GeminiTextPrice = { cached: number; input: number; output: number };

function perToken({ cached, input, output }: GeminiTextPrice) {
  return {
    input: input / TOKENS_PER_MILLION,
    inputCacheRead: cached / TOKENS_PER_MILLION,
    output: output / TOKENS_PER_MILLION,
  };
}

/** From `from` (UTC), it replaces the current price. */
type PriceChange = { from: string; model: string; pricing: ModelPricing };

/** Announced on the providers' pricing pages (checked 28 Dec 2026). */
export const PRICE_CHANGES: readonly PriceChange[] = [
  // Google doubles its prices for Gemini 3.8 Flash and for speech on 1 January 2027.
  {
    from: "2027-01-01T00:00:00Z",
    model: "google/gemini-3.8-flash",
    pricing: {
      ...perToken({ cached: 0.15, input: 1.5, output: 7.5 }),
      serviceTiers: {
        flex: perToken({ cached: 0.075, input: 0.75, output: 3.75 }),
        priority: perToken({ cached: 0.27, input: 2.7, output: 13.5 }),
      },
    },
  },
  {
    from: "2027-01-01T00:00:00Z",
    model: "google/gemini-3.8-flash-lite-tts",
    pricing: geminiSpeech({ audio: 12, text: 1 }),
  },
  {
    from: "2027-01-01T00:00:00Z",
    model: "google/gemini-3.8-flash-tts",
    pricing: geminiSpeech({ audio: 18, text: 1 }),
  },
];
