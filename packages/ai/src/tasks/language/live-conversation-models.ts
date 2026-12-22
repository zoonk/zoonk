/**
 * Replaced GPT-Live-1.1 (22 Dec 2026). Asked to repeat 35 recordings of real people twice, it got 62
 * of 70 right to GPT-Live's 43, most of the gap on accented English. On 12 spoken calls with a 1 s
 * pause inside each line, it talked over 1 of 52 pauses to GPT-Live's 20 of 47 and passed every code
 * check to GPT-Live's 7 of 12, at $0.026 a minute to $0.058, answering in 1.63 s p50 to 1.16 s. Each
 * reply bills the whole call again, so a call costs more a minute the longer it runs: about $0.036
 * over six minutes, level with GPT-Live near 14. AI Gateway serves it only over a WebSocket whose
 * instructions the browser sends, and refuses these voice activity settings. No backup on another
 * provider: GPT-Live would need a second protocol, ending and price in each app.
 */
export const LIVE_CONVERSATION_MODEL = "google/gemini-live-1";

export type LiveConversationVoice = { language: string; voice: string };

const LATIN_AMERICAN_SPANISH = { language: "es-MX", voice: "es-419-assistant-9" };

/** Voices native to a variety, by language and country. */
const NATIVE_VOICES: Readonly<Partial<Record<string, LiveConversationVoice>>> = {
  "es-AR": { language: "es-AR", voice: "es-419-assistant-7" },
  "es-ES": { language: "es-ES", voice: "es-es-assistant-4" },
  "pt-BR": { language: "pt-BR", voice: "pt-br-assistant-5" },
  "pt-PT": { language: "pt-PT", voice: "pt-pt-assistant-1" },
};

const MULTILINGUAL_VOICE = "callirrhoe";

/** The countries whose English Google speaks with its own accent. */
const ENGLISH_ACCENTS = new Set(["AU", "GB", "IN", "NG", "SG", "US"]);

/** Without a language, Google's voices speak every language with an American accent. */
export function getLiveConversationVoice({
  targetLanguage,
  targetRegion,
}: {
  targetLanguage: string;
  targetRegion?: string | null;
}): LiveConversationVoice {
  const { language, region } = new Intl.Locale(targetLanguage).maximize();
  const native = NATIVE_VOICES[`${language}-${targetRegion || region}`];

  if (native) {
    return native;
  }

  if (language === "es") {
    return LATIN_AMERICAN_SPANISH;
  }

  const accent =
    language === "en" && ENGLISH_ACCENTS.has(targetRegion ?? "") ? targetRegion : region;

  return (
    NATIVE_VOICES[`${language}-${region}`] ?? {
      language: `${language}-${accent}`,
      voice: MULTILINGUAL_VOICE,
    }
  );
}
