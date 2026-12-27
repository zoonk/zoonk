import { getBaseLanguage, hasLatinLetter, isWrittenInLatin } from "@zoonk/utils/languages";
import { segmentWords } from "@zoonk/utils/string";
import { type WordIpa } from "../language/word-ipa";
import { type WordReading } from "./language-audio-prompt";
import { type SpeechModelName, getSpeakingModels, speechModels } from "./speech-models";
import { type LanguageAudioUsage } from "./voice-clip-with-model";

/**
 * Voices finish a phrase left open, such as "vivo in" or "vivo in…"; a sentence ends where its
 * text does, even inside quotes or brackets ("「ありがとう。」", "« Fin. »").
 */
const SENTENCE_END = /(?<![.…])\p{Sentence_Terminal}[\s\p{Pe}\p{Pf}"']*$/u;

/** Only a clip of an open phrase can say more than its text, so only those owe a check. */
export function isOpenPhrase(text: string): boolean {
  return !SENTENCE_END.test(text);
}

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

/** What decides a clip's voicing, whoever plans it. */
export type ClipVoicingInput = {
  /** False when a learner waits on the clip and its ending is checked afterwards. */
  checkEnding?: boolean;
  language: string;
  model?: SpeechModelName;
  reading?: WordReading;
  /** The models whose clips are being replaced. */
  skipModels?: readonly string[];
  text: string;
  usage?: LanguageAudioUsage;
};

/**
 * Only a word alone gets read the English way: in a sentence the other words give the language
 * away. Every other clip is planned without a paid call.
 */
export function owesWordIpa({ language, reading, text, usage }: ClipVoicingInput): boolean {
  return (
    !reading &&
    !usage &&
    getBaseLanguage(language) !== "en" &&
    hasLatinLetter(text) &&
    isWrittenInLatin(text) &&
    segmentWords(text).length === 1
  );
}

/** Two tries at each way of asking for a reading, since each gets some words wrong most of the time. */
const READING_VOICINGS = 4;

export function buildClipVoicingPlan({
  checkEnding = true,
  language,
  lookAlike,
  model,
  reading,
  skipModels,
  text,
}: ClipVoicingInput & { lookAlike: LookAlike | null }): ClipVoicingPlan {
  const owesEndingCheck = checkEnding && isOpenPhrase(text);

  if (reading) {
    // Our only other provider, MAI-Voice, gets no instructions through getSpeechRequest.
    // Without the meaning or IPA it gets identical requests for both readings, so leave the clip owed during an outage.
    return {
      lookAlike: null,
      models: Array.from({ length: READING_VOICINGS }, () => speechModels.geminiFlash),
      owesEndingCheck,
    };
  }

  return {
    lookAlike,
    models: getSpeechModels({ language, lookAlike, skipModels, ...(model ? { model } : {}) }),
    owesEndingCheck,
  };
}
