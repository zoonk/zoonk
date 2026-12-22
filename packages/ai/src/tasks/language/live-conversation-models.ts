/**
 * GPT-Live-1.2 costs the same but lost (comparison `gpt-live-1-2`, 19 Dec 2026, open-ended calls,
 * typed replies, 12 cases × 3 runs): it asked another question while the learner was still writing
 * in 25 of 36 calls (1.1: 6 of 36), still in 18 of 24 with `speech_eagerness: "low"`, and its first
 * words came later (p50 1.04 s against 0.76 s). Its system card also reports a gore regression for
 * under-18 voice users with delegation on, as these calls run, with a fix due in January 2027.
 * 1.1 replaced GPT-Live-1, which shuts down on 1 June 2027 (comparison `gpt-live-1-1`, 2 Dec 2026),
 * for gains the eval can't see: transcribing the learner's speech and keeping one accent.
 * No backup on another provider yet: Gemini Live would need its own server-made session and a
 * second realtime client in each app. On 12 calls with typed replies (21 Dec 2026), Gemini Live 1
 * passed every code check, spoke first at 0.53 s p50 and cost about $0.03 a minute to GPT-Live's
 * $0.05; Muse Realtime Voice 1.0 passed them all too, at 0.92 s and $0.02. Neither has been tried on
 * a learner's voice, and Gemini Live Duplex 1 closes a call that sends it text.
 */
export const LIVE_CONVERSATION_MODEL = "openai/gpt-live-1.1";

/**
 * Brazilian Portuguese has natural voices of its own; GPT-Live's others are English with a regional
 * accent, so every other language keeps Marin, the default.
 */
const LIVE_CONVERSATION_VOICES: Readonly<Partial<Record<string, string>>> = { pt: "bossa" };
const DEFAULT_LIVE_CONVERSATION_VOICE = "marin";

export function getLiveConversationVoice(targetLanguage: string): string {
  const language = targetLanguage.split("-")[0] ?? targetLanguage;
  return LIVE_CONVERSATION_VOICES[language] ?? DEFAULT_LIVE_CONVERSATION_VOICE;
}
