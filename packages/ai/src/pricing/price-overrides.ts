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

/** Dollars per million tokens. */
type TokenPrice = { cacheRead: number; input: number; output: number };

function perMillionTokens({ cacheRead, input, output }: TokenPrice): ModelPricing {
  return {
    input: input / TOKENS_PER_MILLION,
    inputCacheRead: cacheRead / TOKENS_PER_MILLION,
    output: output / TOKENS_PER_MILLION,
  };
}

/** AI Gateway's price on 11 Oct 2026. */
const MAI_VOICE_FLASH_USD_PER_MILLION_CHARACTERS = 15;

function perMillionCharacters(usd: number): ModelPricing {
  return { input: 0, output: 0, perCharacter: usd / TOKENS_PER_MILLION };
}

/** Azure's retail price list for fast transcription (4 Dec 2026), billed by the second. */
const AZURE_FAST_TRANSCRIPTION_USD_PER_HOUR = 0.36;
const SECONDS_PER_HOUR = 3600;

/** OpenAI's price for GPT-Live-1.2 (19 Dec 2026), the same as 1.1's; the gateway doesn't list it yet. */
const GPT_LIVE_USD_PER_MINUTE = 0.05;
const SECONDS_PER_MINUTE = 60;

/**
 * Models the gateway's list doesn't price, from the providers' pricing pages (6 Oct 2026), and
 * Muse Ember 1.1, which the gateway lists free until 15 Dec 2026, at its announced price after.
 */
export const PRICE_OVERRIDES: Readonly<Record<string, ModelPricing>> = {
  "azure/fast-transcription": {
    input: 0,
    output: 0,
    perSecond: AZURE_FAST_TRANSCRIPTION_USD_PER_HOUR / SECONDS_PER_HOUR,
  },
  "google/gemini-2.5-flash-preview-tts": geminiSpeech({ audio: 10, text: 0.5 }),
  "google/gemini-3.8-flash-lite-tts": geminiSpeech({ audio: 6, text: 0.5 }),
  "google/gemini-3.8-flash-tts": geminiSpeech({ audio: 9, text: 0.5 }),
  "meta/muse-ember-1.1": perMillionTokens({ cacheRead: 0.002, input: 0.07, output: 0.35 }),
  "microsoft/mai-voice-2.1-flash": perMillionCharacters(MAI_VOICE_FLASH_USD_PER_MILLION_CHARACTERS),
  "openai/gpt-live-1.2": {
    input: 0,
    output: 0,
    perSecond: GPT_LIVE_USD_PER_MINUTE / SECONDS_PER_MINUTE,
  },
};

/** The day a model the gateway doesn't list came out, so the evals can tell it's the newer one. */
export const RELEASE_OVERRIDES: Readonly<Record<string, string>> = {
  "google/gemini-4-live": "2026-12-02",
  "openai/gpt-live-1.2": "2026-12-18",
};

/** From `from` (UTC), it replaces the current price. */
type PriceChange = { from: string; model: string; pricing: ModelPricing };

/** Announced on the providers' pricing pages (checked 6 Oct 2026). */
export const PRICE_CHANGES: readonly PriceChange[] = [
  // Google doubles its speech prices on 1 January 2027.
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
