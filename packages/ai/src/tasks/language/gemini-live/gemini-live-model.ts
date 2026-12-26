import { getTaughtRegion } from "@zoonk/utils/language-regions";

export const GEMINI_LIVE_MODEL = "google/gemini-live-1";

export type GeminiLiveVoice = { language: string; voice: string };

const LATIN_AMERICAN_SPANISH = { language: "es-MX", voice: "es-419-assistant-9" };

/** Voices native to a variety, by language and country. */
const NATIVE_VOICES: Readonly<Partial<Record<string, GeminiLiveVoice>>> = {
  "es-AR": { language: "es-AR", voice: "es-419-assistant-7" },
  "es-ES": { language: "es-ES", voice: "es-es-assistant-4" },
  "pt-BR": { language: "pt-BR", voice: "pt-br-assistant-5" },
  "pt-PT": { language: "pt-PT", voice: "pt-pt-assistant-1" },
};

const MULTILINGUAL_VOICE = "callirrhoe";

/** The countries whose English Google speaks with its own accent. */
const ENGLISH_ACCENTS = new Set(["AU", "GB", "IN", "NG", "SG", "US"]);

/** Without a language, Google's voices speak every language with an American accent. */
export function getGeminiLiveVoice({
  targetLanguage,
  targetRegion,
}: {
  targetLanguage: string;
  targetRegion?: string | null;
}): GeminiLiveVoice {
  const { language, region: likelyRegion } = new Intl.Locale(targetLanguage).maximize();

  const region =
    new Intl.Locale(targetLanguage).region ?? getTaughtRegion(language) ?? likelyRegion;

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
