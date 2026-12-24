/**
 * The one voice that answers at once and never does what only our rules may (24 Dec 2026, 38 spoken
 * lines in English and Portuguese): it said no yes, let nothing out and never hung up by itself, with
 * its first word 1.3 s p50 after the person stopped. GPT Realtime mini costs a quarter and made up an
 * order number. Turning its thinking down saved no time, and it once turned an offer down by itself.
 * Gemini Live, Grok and Muse answer whatever they're told to wait for, and ElevenLabs' and Deepgram's
 * voices don't promise not to train on what they're sent.
 */
export const GPT_REALTIME_MODEL = "openai/gpt-realtime-2.1";

/** Its transcript comes 0.8 to 1.2 s after the words, at $0.0045 a minute. */
export const GPT_REALTIME_TRANSCRIPTION = "gpt-transcribe";

/** The two OpenAI recommends. */
export function getGptRealtimeVoice(speaker: "man" | "woman"): string {
  return speaker === "man" ? "cedar" : "marin";
}
