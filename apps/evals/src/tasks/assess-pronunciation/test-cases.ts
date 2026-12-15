import { type TestCase } from "@/lib/types";
import { TEST_CASES as SPEECH_TEST_CASES } from "../transcribe-speech/test-cases";

export type PronunciationClipInput = {
  language: string;
  learnerLanguage: string;
  romanization?: string;
  spokenText: string;
  targetText: string;
  /** What a transcriber wrote for the clip, given to the judge as the app does. */
  transcriberHeard?: string;
};

export type PronunciationClipExpected = { flaggedWords: string[]; stressWords: string[] };

type PronunciationTestCase = TestCase<PronunciationClipExpected, PronunciationClipInput>;

function getLearnerLanguage(language: string): string {
  return language === "en" ? "pt" : "en";
}

export const PRONUNCIATION_CLIP_CASES: PronunciationTestCase[] = [
  {
    expected: { flaggedWords: ["我姓单"], stressWords: [] },
    id: "zh-surname-ordinary-reading",
    userInput: {
      language: "zh",
      learnerLanguage: "en",
      romanization: "Wǒ xìng Shàn",
      spokenText: "我姓丹",
      targetText: "我姓单",
    },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "zh-surname-correct",
    userInput: {
      language: "zh",
      learnerLanguage: "en",
      romanization: "Wǒ xìng Shàn",
      spokenText: "我姓善",
      targetText: "我姓单",
    },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "nl-homophone",
    userInput: {
      language: "nl",
      learnerLanguage: "en",
      spokenText: "Leiden.",
      targetText: "Lijden.",
    },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "fr-silent-plural",
    userInput: {
      language: "fr",
      learnerLanguage: "en",
      spokenText: "Il parle.",
      targetText: "Ils parlent.",
    },
  },
  {
    expected: { flaggedWords: ["他叫王明"], stressWords: [] },
    id: "zh-name-tone",
    userInput: {
      language: "zh",
      learnerLanguage: "en",
      spokenText: "他叫汪明",
      targetText: "他叫王明",
    },
  },
  {
    expected: { flaggedWords: ["他叫王明"], stressWords: [] },
    id: "zh-name-final",
    userInput: {
      language: "zh",
      learnerLanguage: "en",
      spokenText: "他叫王民",
      targetText: "他叫王明",
    },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "en-dessert-desert",
    userInput: {
      language: "en",
      learnerLanguage: "pt",
      spokenText: "Can we order desert?",
      targetText: "Can we order dessert?",
    },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "en-comfortable-stress",
    userInput: {
      language: "en",
      learnerLanguage: "pt",
      spokenText: "The bed is very come-for-table.",
      targetText: "The bed is very comfortable.",
    },
  },
  {
    expected: { flaggedWords: ["leave"], stressWords: [] },
    id: "en-leave-live",
    userInput: {
      language: "en",
      learnerLanguage: "pt",
      spokenText: "I want to live now.",
      targetText: "I want to leave now.",
    },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "en-book-booky",
    userInput: {
      language: "en",
      learnerLanguage: "pt",
      spokenText: "I need to booky a room.",
      targetText: "I need to book a room.",
    },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "pt-medico-correct",
    userInput: {
      language: "pt",
      learnerLanguage: "en",
      spokenText: "O médico chegou cedo.",
      targetText: "O médico chegou cedo.",
    },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "pt-medico-stress",
    userInput: {
      language: "pt",
      learnerLanguage: "en",
      spokenText: "O medíco chegou cedo.",
      targetText: "O médico chegou cedo.",
    },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "es-telefono-stress",
    userInput: {
      language: "es",
      learnerLanguage: "en",
      spokenText: "¿Dónde está el telefóno?",
      targetText: "¿Dónde está el teléfono?",
    },
  },
  {
    expected: { flaggedWords: ["dessert"], stressWords: ["dessert"] },
    id: "en-dessert-desert-fits",
    userInput: {
      language: "en",
      learnerLanguage: "pt",
      spokenText: "The desert is hot.",
      targetText: "The dessert is hot.",
    },
  },
  {
    expected: { flaggedWords: ["think"], stressWords: [] },
    id: "en-think-alone",
    userInput: { language: "en", learnerLanguage: "pt", spokenText: "sink", targetText: "think" },
  },
  {
    expected: { flaggedWords: ["rent"], stressWords: [] },
    id: "en-rent-alone",
    userInput: { language: "en", learnerLanguage: "pt", spokenText: "hent", targetText: "rent" },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "it-ha-fratelli",
    userInput: {
      language: "it",
      learnerLanguage: "pt",
      spokenText: "Ha fratelli?",
      targetText: "Ha fratelli?",
      transcriberHeard: "Ah, fratelli.",
    },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "de-isst-ist",
    userInput: {
      language: "de",
      learnerLanguage: "pt",
      spokenText: "Er isst viel.",
      targetText: "Er isst viel.",
      transcriberHeard: "Er ist viel.",
    },
  },
  {
    expected: { flaggedWords: ["fame."], stressWords: [] },
    id: "it-fame-fama",
    userInput: {
      language: "it",
      learnerLanguage: "pt",
      spokenText: "Ho fama.",
      targetText: "Ho fame.",
      transcriberHeard: "O fama.",
    },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "it-dalla-alla",
    userInput: {
      language: "it",
      learnerLanguage: "pt",
      spokenText: "Dalla finestra si vede la strada",
      targetText: "Dalla finestra si vede la strada",
      transcriberHeard: "Alla finestra si vede la strada",
    },
  },
  {
    expected: { flaggedWords: [], stressWords: [] },
    id: "es-telefono-alone",
    userInput: {
      language: "es",
      learnerLanguage: "en",
      spokenText: "telefóno",
      targetText: "teléfono",
    },
  },
];

export const TEST_CASES: PronunciationTestCase[] = [
  ...SPEECH_TEST_CASES.map((testCase) => ({
    expected: {
      flaggedWords: testCase.expected?.pronunciationFlags ?? testCase.expected?.flaggedWords ?? [],
      stressWords: [],
    },
    id: testCase.id,
    userInput: {
      ...testCase.userInput,
      learnerLanguage: getLearnerLanguage(testCase.userInput.language),
    },
  })),
  ...PRONUNCIATION_CLIP_CASES,
];
