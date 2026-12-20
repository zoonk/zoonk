import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { getBaseLanguage, hasLatinLetter, isWrittenInLatin } from "@zoonk/utils/languages";
import { logWarning } from "@zoonk/utils/logger";
import { segmentWords } from "@zoonk/utils/string";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { getIpaDistance } from "../language/_utils/ipa-similarity";
import { type WordIpa, writeWordIpa } from "../language/word-ipa";
import { isOpenPhrase } from "./hear-clip-ending";
import { type WordReading } from "./language-audio-prompt";
import { type SpeechModelName, getSpeakingModels, speechModels } from "./speech-models";
import { type LanguageAudioUsage } from "./voice-clip-with-model";

/** A word English spells the same, with both readings, so the voice and its listens tell them apart. */
export type LookAlike = { [Key in keyof WordIpa]: NonNullable<WordIpa[Key]> };

/** What every voicing of one text shares: decided once, before the first model is asked. */
export type ClipVoicingPlan = {
  lookAlike: LookAlike | null;
  models: SpeechModelName[];
  owesEndingCheck: boolean;
};

/**
 * Each automatic model is tried once: the next one is the retry. An explicit model gets a second
 * attempt, since transport retries can't see silent or malformed audio. A word English spells the
 * same only goes to Gemini Flash: in the 8 Nov 2026 eval Flash Lite misread two such words and
 * MAI-Voice read three the English way.
 */
function chooseSpeechModels({
  lookAlike,
  language,
  model,
}: {
  lookAlike: LookAlike | null;
  language: string;
  model?: SpeechModelName;
}): SpeechModelName[] {
  if (model) {
    return [model, model];
  }

  if (lookAlike) {
    return [speechModels.geminiFlash, speechModels.geminiFlash, speechModels.geminiFlash];
  }

  return [
    ...getSpeakingModels({
      candidates: [
        speechModels.geminiFlash,
        speechModels.geminiFlashLite,
        speechModels.maiVoiceFlash,
      ],
      language,
    }),
  ];
}

/** A clip voiced again skips the models that added to it, unless no other model can voice it. */
function getSpeechModels({
  skipModels = [],
  ...input
}: Parameters<typeof chooseSpeechModels>[0] & { skipModels?: readonly string[] }) {
  const models = chooseSpeechModels(input);
  const others = models.filter((model) => !skipModels.includes(model));
  return others.length > 0 ? others : models;
}

/**
 * Readings at most one sound apart, like German "Kino" /ˈkiːno/ and English /ˈkiːnoʊ/, differ like
 * an accent, and an accent beats silence. Listens can't be trusted there: on 20 Dec 2026 every
 * model tried (Gemini 3.5 Flash Lite, Gemini 3.8 Flash, MiMo V2.6 Flash and Pro) heard a German
 * "Kino" clip as English in 2 or 3 of 3 runs, and production's listens left "Kino" silent.
 */
const ACCENT_SOUNDS = 1;

/**
 * Only a word alone gets read the English way: in a sentence the other words give the language
 * away. Null when English says the same sounds, or all but one (Finnish "än", German "Kino"), since
 * no clip could be heard closer to one reading than the other, and when the IPA couldn't be
 * written: the word is still voiced, as no audio is worse, so that failure is logged here instead
 * of retried.
 */
async function findLookAlike({
  analytics,
  language,
  text,
  usage,
}: {
  analytics?: AiGenerationContext;
  language: string;
  text: string;
  usage?: LanguageAudioUsage;
}): Promise<LookAlike | null> {
  const canLookEnglish =
    !usage &&
    getBaseLanguage(language) !== "en" &&
    hasLatinLetter(text) &&
    isWrittenInLatin(text) &&
    segmentWords(text).length === 1;

  if (!canLookEnglish) {
    return null;
  }

  const { data, error } = await safeAsync(() => writeWordIpa({ analytics, language, word: text }));

  if (error) {
    logWarning("Writing a word's IPA failed; voicing it without:", error.name);
    return null;
  }

  const { englishIpa, ipa } = data.data;

  if (!englishIpa || !ipa || getIpaDistance(ipa, englishIpa) <= ACCENT_SOUNDS) {
    return null;
  }

  return { englishIpa, ipa };
}

/**
 * At most one paid call: a single non-English word gets its IPA. `checkEnding: false` when a
 * learner waits on the clip and its ending is checked afterwards. `skipModels` names the models
 * whose clips are being replaced.
 */
export async function planClipVoicing({
  analytics,
  checkEnding = true,
  language,
  model,
  reading,
  skipModels,
  text,
  usage,
}: {
  analytics?: AiGenerationContext;
  checkEnding?: boolean;
  language: string;
  model?: SpeechModelName;
  reading?: WordReading;
  skipModels?: readonly string[];
  text: string;
  usage?: LanguageAudioUsage;
}): Promise<ClipVoicingPlan> {
  if (reading) {
    // Our only other provider, MAI-Voice, gets no instructions through getSpeechRequest.
    // Without the meaning or IPA it gets identical requests for both readings, so leave the clip owed during an outage.
    return {
      lookAlike: null,
      models: [speechModels.geminiFlash, speechModels.geminiFlash],
      owesEndingCheck: checkEnding && isOpenPhrase(text),
    };
  }

  const lookAlike = await findLookAlike({ analytics, language, text, usage });

  return {
    lookAlike,
    models: getSpeechModels({ language, lookAlike, skipModels, ...(model ? { model } : {}) }),
    owesEndingCheck: checkEnding && isOpenPhrase(text),
  };
}
