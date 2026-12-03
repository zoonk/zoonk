/**
 * GPT-Live-1 shuts down on 1 June 2027. In the live-conversation eval (comparison `gpt-live-1-1`,
 * 2 Dec 2026, typed replies only), 1.1 met the same objectives but spoke while the learner was
 * still writing in 6 of 48 calls over two prompt wordings (GPT-Live-1: 2 of 48) and ran about 9%
 * longer. Its gains, transcribing the learner's speech and keeping one accent, are ones the eval
 * can't see.
 * No backup on another provider yet: Gemini Live would need its own server-made session and a
 * second realtime client in each app.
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
