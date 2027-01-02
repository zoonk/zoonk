import { type TTSVoice, getBaseLanguage } from "@zoonk/utils/languages";
import { getPromptVersion } from "@zoonk/utils/prompt-version";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { type SpeechModelName, speechModels } from "./speech-models";
import { getSpeechRequest } from "./speech-request";

/**
 * Which reading of a spelling a word or line needs: its IPA, or its romanization when that says it.
 * A line and a tile come without a meaning, since their romanization already tells readings apart.
 */
export type WordReading = {
  ipa?: string;
  learnerLanguage?: string;
  romanization: string | null;
  translation?: string;
};

/** One voice for every clip, so a word sounds the same in every lesson and screen. */
export const DEFAULT_LANGUAGE_AUDIO_VOICE: TTSVoice = "Kore";

const READ_ALOUD_TEMPLATE =
  "The following text is {{LANGUAGE}}. Speak clearly at a moderate pace suitable for language learners. Enunciate each word precisely; read it aloud in {{LANGUAGE}}.";

const NATIVE_SOUNDS_TEMPLATE =
  'Some words may look like English words but they are {{LANGUAGE}} words and must be pronounced according to {{LANGUAGE}} phonology. For example, "fruit" in Dutch is pronounced "frœyt", not the English "froot."';

const WORD_IPA_TEMPLATE =
  "The text is the {{LANGUAGE}} word, not the English word spelled the same. Pronounce it /{{IPA}}/.";

/**
 * Quotes the word from its stress on, though for "ˈædrɛs" that's more than one syllable: told to
 * stress the syllable after ˈ, the voice gets more words wrong.
 */
function describeSpokenReading({ language, reading }: { language: string; reading: WordReading }) {
  const { learnerLanguage, translation } = reading;
  const [, stressed, ...otherStresses] = reading.ipa?.split("ˈ") ?? [];

  const sound = reading.ipa
    ? `pronounced /${reading.ipa}/`
    : `romanized ${JSON.stringify(reading.romanization)}`;

  const stress =
    stressed && otherStresses.length === 0
      ? ` Its strongest syllable is /${stressed}/: say that one longer, louder and higher than the rest.`
      : "";

  if (!learnerLanguage || !translation) {
    return `Say the ${language} text that is ${sound}.${stress}`;
  }

  const meaningLanguage = getPromptLanguageName({ language: learnerLanguage });

  return `Say the ${language} word that is ${sound}, meaning ${JSON.stringify(translation)} in ${meaningLanguage}.${stress}`;
}

/**
 * Without it, a phrase left open on purpose ("vivo in") can come out finished ("vivo in ca").
 * Appending a full stop to the text instead still adds speech to some.
 */
const SAY_ONLY_THE_TEXT =
  "Say only the given text, exactly once. It may be an unfinished phrase that ends mid-sentence: stop right after its last word and add nothing (no other word, syllable, laugh or sound).";

function fillLanguage(template: string, languageName: string): string {
  return template.replaceAll("{{LANGUAGE}}", () => languageName);
}

/**
 * Names the language even for English: text-to-speech otherwise guesses it, and a short or
 * borrowed-word sentence can come out with another language's sounds. Kept apart from the task's
 * Markdown prompts so tests can replace it alone. The version covers only what `model` is sent.
 */
export function getLanguageAudioPrompt({
  ipa,
  language,
  model = speechModels.geminiFlash,
  reading,
  readingClearly = false,
  usagePrompt = "",
}: {
  /** For a single word English spells the same. */
  ipa?: string;
  language: string;
  model?: SpeechModelName;
  reading?: WordReading;
  /**
   * Asked to speak clearly, the voice stresses a word's last syllable: right for "to update", wrong
   * for "the address" and "the present". Told only the reading, it's the other way around, so a
   * retry switches between the two.
   */
  readingClearly?: boolean;
  usagePrompt?: string;
}): { instructions: string; promptVersion: string } {
  const languageName = getPromptLanguageName({ language });
  const isEnglish = getBaseLanguage(language) === "en";

  const readAloud = fillLanguage(READ_ALOUD_TEMPLATE, languageName);

  const howToRead = reading
    ? [readingClearly ? readAloud : "", describeSpokenReading({ language: languageName, reading })]
    : [
        isEnglish ? "" : fillLanguage(NATIVE_SOUNDS_TEMPLATE, languageName),
        usagePrompt,
        readAloud,
        ipa ? fillLanguage(WORD_IPA_TEMPLATE, languageName).replace("{{IPA}}", () => ipa) : "",
      ];

  const instructions = [...howToRead, SAY_ONLY_THE_TEXT].filter(Boolean).join("\n\n");

  const sent = getSpeechRequest({
    instructions,
    language,
    model,
    voice: DEFAULT_LANGUAGE_AUDIO_VOICE,
  });

  return {
    instructions,
    promptVersion: getPromptVersion({ systemPrompt: `${sent.voice}\n${sent.instructions ?? ""}` }),
  };
}
