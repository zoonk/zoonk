import { type TestCase } from "@/lib/types";
import {
  type LanguageLessonContent,
  type LanguageLessonInputs,
} from "@zoonk/ai/tasks/language/language-lesson";
import { listLanguageReviewScreens } from "@zoonk/core/library/language/_utils/language-review-screens";
import { type LessonQualityCheckExpected } from "../lesson-quality-check/test-cases";
import { LANGUAGE_LESSONS, patchAt, plantSlip } from "./language-lessons";
import { RESPELLING_LESSONS } from "./respelling-lessons";

export type LanguageLessonCheckInput = {
  lesson: LanguageLessonContent;
  writer: LanguageLessonInputs;
};

const {
  englishIntroductions,
  italianFurniture,
  italianGreetings,
  italianPastWeather,
  spanishSlowly,
  swedishNames,
} = LANGUAGE_LESSONS;

/** The 1-based number the reviewer gives the first screen of `kind` whose content shows `text`. */
function screenOf(input: LanguageLessonCheckInput, kind: string, text: string): number {
  const screens = listLanguageReviewScreens({
    content: input.lesson,
    learnerLanguage: input.writer.learnerLanguage,
    targetLanguage: input.writer.targetLanguage,
  });

  const index = screens.findIndex(
    (screen) => screen.kind === kind && JSON.stringify(screen.content).includes(text),
  );

  if (index === -1) {
    throw new Error(`No ${kind} screen shows ${text}`);
  }

  return index + 1;
}

function clean(id: string, input: LanguageLessonCheckInput) {
  return { expected: { verdict: "pass" } as const, id, userInput: input };
}

function slip({
  id,
  input,
  kind,
  text,
}: {
  id: string;
  input: LanguageLessonCheckInput;
  kind: string;
  text: string;
}) {
  return {
    expected: { screen: screenOf(input, kind, text), verdict: "fail" } as const,
    id,
    userInput: input,
  };
}

function respelled({
  id,
  input,
  pronunciation,
  word,
}: {
  id: string;
  input: LanguageLessonCheckInput;
  pronunciation: string;
  word: string;
}) {
  return slip({
    id,
    input: plantSlip(input, (lesson) => ({
      ...lesson,
      words: lesson.words.map((item) => (item.word === word ? { ...item, pronunciation } : item)),
    })),
    kind: "vocabulary",
    text: pronunciation,
  });
}

const SLOW_DOWN = {
  explanation: "To ask a stranger to slow down, start with “¿Puede…?” and end with “por favor”.",
  lines: [
    { speaker: "them", text: "Hola, ¿qué necesita?", translation: "Hi, what do you need?" },
    { speaker: "you", text: "Perdón, no entiendo", translation: "Sorry, I don't understand" },
    { speaker: "them", text: "¿Qué necesita usted?", translation: "What do you need?" },
  ],
  prompt: "The pharmacist says it again, just as fast. What do you say?",
  replies: [
    {
      isBest: true,
      text: "¿Puede hablar más despacio, por favor?",
      translation: "Can you speak more slowly, please?",
      why: "This politely asks the pharmacist to slow down.",
    },
    {
      isBest: false,
      text: "¿Puede hablar más rápido, por favor?",
      translation: "Can you speak faster, please?",
      why: "This asks the pharmacist to speak faster, the opposite of what you need.",
    },
    {
      isBest: false,
      text: "Hablo más despacio",
      translation: "I speak more slowly",
      why: "This talks about how you speak instead of asking the pharmacist to slow down.",
    },
  ],
  scene: "A pharmacy in Mexico, with the pharmacist",
} as const satisfies NonNullable<LanguageLessonContent["dialogue"]>;

const spanishSlowlyDialogue = plantSlip(spanishSlowly, (lesson) => ({
  ...lesson,
  dialogue: structuredClone(SLOW_DOWN),
}));

/** The slips are the kinds learners met in published lessons (#2506, #2414). */
export const TEST_CASES: TestCase<LessonQualityCheckExpected, LanguageLessonCheckInput>[] = [
  clean("pt-it-greetings-clean", italianGreetings),
  clean("en-es-slowly-clean", spanishSlowly),
  clean("pt-en-introductions-clean", englishIntroductions),
  clean("pt-it-past-weather-clean", italianPastWeather),
  clean("en-es-slowly-dialogue-clean", spanishSlowlyDialogue),
  clean("pt-it-furniture-clean", italianFurniture),
  clean("en-sv-names-clean", swedishNames),
  slip({
    id: "pt-it-furniture-closed-o-respelled-open",
    input: plantSlip(italianFurniture, (lesson) => ({
      ...lesson,
      words: patchAt(lesson.words, 0, { pronunciation: "SÓ-pra" }),
    })),
    kind: "vocabulary",
    text: "SÓ-pra",
  }),
  slip({
    id: "pt-it-past-weather-closed-e-respelled-open",
    input: plantSlip(italianPastWeather, (lesson) => ({
      ...lesson,
      words: patchAt(lesson.words, 1, { pronunciation: "fa-TCHÊ-va FRÉD-do" }),
    })),
    kind: "vocabulary",
    text: "FRÉD-do",
  }),
  slip({
    id: "pt-it-past-weather-open-e-respelled-closed",
    input: plantSlip(italianPastWeather, (lesson) => ({
      ...lesson,
      words: patchAt(lesson.words, 2, { pronunciation: "TCHÊ-ra il SÔ-le" }),
    })),
    kind: "vocabulary",
    text: "TCHÊ-ra",
  }),
  slip({
    id: "pt-it-greetings-buonanotte-also-right",
    input: plantSlip(italianGreetings, (lesson) => ({
      ...lesson,
      words: patchAt(lesson.words, 1, { distractors: ["buongiorno", "grazie", "buonanotte"] }),
    })),
    kind: "translation",
    text: "buonanotte",
  }),
  slip({
    id: "pt-it-greetings-closed-e-respelled-open",
    input: plantSlip(italianGreetings, (lesson) => ({
      ...lesson,
      words: patchAt(lesson.words, 1, { pronunciation: "buo-na-SÉ-ra" }),
    })),
    kind: "vocabulary",
    text: "SÉ-ra",
  }),
  slip({
    id: "pt-it-greetings-split-word-typo",
    input: plantSlip(italianGreetings, (lesson) => ({
      ...lesson,
      sentences: patchAt(lesson.sentences, 0, {
        speakingPrompt: "Cumpri mente a senhora Rossi de manhã.",
      }),
    })),
    kind: "spokenAnswer",
    text: "Cumpri mente",
  }),
  slip({
    id: "en-es-slowly-informal-tile-also-right",
    input: plantSlip(spanishSlowly, (lesson) => ({
      ...lesson,
      sentences: patchAt(lesson.sentences, 1, { distractors: ["Puedes", "rápido"] }),
    })),
    kind: "reading",
    text: "Puedes",
  }),
  slip({
    id: "en-es-slowly-respelling-contradicts-tip",
    input: plantSlip(spanishSlowly, (lesson) => ({
      ...lesson,
      words: patchAt(lesson.words, 2, { pronunciation: "OH-trah VEHS" }),
    })),
    kind: "vocabulary",
    text: "VEHS",
  }),
  slip({
    id: "pt-en-introductions-own-name-fixed-target",
    input: plantSlip(englishIntroductions, (lesson) => ({
      ...lesson,
      sentences: patchAt(lesson.sentences, 0, { speakingPrompt: "Apresente-se usando seu nome." }),
    })),
    kind: "spokenAnswer",
    text: "Apresente-se usando seu nome",
  }),
  slip({
    id: "pt-en-introductions-letter-gives-answer-away",
    input: plantSlip(englishIntroductions, (lesson) => ({
      ...lesson,
      words: patchAt(lesson.words, 0, {
        distractors: ["B", "C", "D"],
        note: null,
        pronunciation: "ÊI",
        tip: null,
        translation: "a letra A",
        word: "A",
      }),
    })),
    kind: "translation",
    text: "a letra A",
  }),
  slip({
    id: "pt-en-introductions-split-word-typo",
    input: plantSlip(englishIntroductions, (lesson) => ({
      ...lesson,
      practice: patchAt(lesson.practice, 0, {
        question: "Comple te para dizer que você é do Brasil.",
      }),
    })),
    kind: "fillBlank",
    text: "Comple te",
  }),
  slip({
    id: "en-es-slowly-dialogue-translation-hides-mistake",
    input: plantSlip(spanishSlowlyDialogue, (lesson) => ({
      ...lesson,
      dialogue: lesson.dialogue && {
        ...lesson.dialogue,
        replies: patchAt(lesson.dialogue.replies, 2, {
          text: "¿Puede habla más despacio, por favor?",
          translation: "Can you speak more slowly, please?",
          why: "After “puede”, use “hablar”, not “habla”.",
        }),
      },
    })),
    kind: "activity",
    text: "Puede habla más",
  }),
  slip({
    id: "pt-it-furniture-dialogue-only-best-reply-on-subject",
    input: plantSlip(italianFurniture, (lesson) => ({
      ...lesson,
      dialogue: {
        explanation: "Use `entra molta luce` para dizer que um ambiente recebe bastante luz.",
        lines: [
          { speaker: "them", text: "Com'è la stanza?", translation: "Como é o quarto?" },
          { speaker: "you", text: "È grande", translation: "É grande" },
          { speaker: "them", text: "E la luce?", translation: "E a luz?" },
        ],
        prompt: "O proprietário pergunta sobre a luz. O que você diz?",
        replies: [
          {
            isBest: true,
            text: "Entra molta luce dalla finestra",
            translation: "Entra muita luz pela janela",
            why: "A resposta descreve diretamente a luz que entra no quarto.",
          },
          {
            isBest: false,
            text: "La casa è in città",
            translation: "A casa fica na cidade",
            why: "Isso informa a localização da casa, não como é a luz.",
          },
          {
            isBest: false,
            text: "Il divano è grande",
            translation: "O sofá é grande",
            why: "Isso descreve o sofá, não a luz.",
          },
        ],
        scene: "Durante uma visita, você conversa com o proprietário",
      },
    })),
    kind: "activity",
    text: "E la luce?",
  }),
  slip({
    id: "pt-it-past-weather-split-non-word",
    input: plantSlip(italianPastWeather, (lesson) => ({
      ...lesson,
      practice: patchAt(lesson.practice, 0, { distractors: ["piove", "grand inava"] }),
    })),
    kind: "fillBlank",
    text: "grand inava",
  }),
  slip({
    id: "pt-en-ordinary-word-marked-as-homograph",
    input: plantSlip(RESPELLING_LESSONS.portugueseToEnglish, (lesson) => ({
      ...lesson,
      words: patchAt(lesson.words, 1, { readingIpa: "təˈɡɛðər" }),
    })),
    kind: "vocabulary",
    text: "təˈɡɛðər",
  }),
  clean("pt-en-respelling-clean", RESPELLING_LESSONS.portugueseToEnglish),
  clean("es-en-respelling-clean", RESPELLING_LESSONS.spanishToEnglish),
  clean("fr-en-respelling-clean", RESPELLING_LESSONS.frenchToEnglish),
  clean("de-en-respelling-clean", RESPELLING_LESSONS.germanToEnglish),
  clean("tr-en-respelling-clean", RESPELLING_LESSONS.turkishToEnglish),
  clean("ja-en-respelling-clean", RESPELLING_LESSONS.japaneseToEnglish),
  clean("pt-ja-respelling-clean", RESPELLING_LESSONS.portugueseToJapanese),
  clean("pl-ja-respelling-clean", RESPELLING_LESSONS.polishToJapanese),
  clean("en-de-respelling-clean", RESPELLING_LESSONS.englishToGerman),
  clean("en-ru-respelling-clean", RESPELLING_LESSONS.englishToRussian),
  respelled({
    id: "pt-en-respelling-voiced-th-read-as-t",
    input: RESPELLING_LESSONS.portugueseToEnglish,
    pronunciation: "mai BRÂ-ther",
    word: "my brother",
  }),
  respelled({
    id: "pt-en-respelling-thursday-starts-with-f",
    input: RESPELLING_LESSONS.portugueseToEnglish,
    pronunciation: "FÊRZ-dei",
    word: "Thursday",
  }),
  respelled({
    id: "es-en-respelling-voiced-th-read-as-t",
    input: RESPELLING_LESSONS.spanishToEnglish,
    pronunciation: "mai MA-ther",
    word: "my mother",
  }),
  slip({
    id: "pt-en-respelling-kept-th-without-tip",
    input: plantSlip(RESPELLING_LESSONS.portugueseToEnglish, (lesson) => ({
      ...lesson,
      words: patchAt(lesson.words, 2, { tip: null }),
    })),
    kind: "vocabulary",
    text: "THÊRZ-dei",
  }),
  slip({
    id: "es-en-respelling-tip-voices-this",
    input: plantSlip(RESPELLING_LESSONS.spanishToEnglish, (lesson) => ({
      ...lesson,
      words: patchAt(lesson.words, 1, {
        distractors: ["these are", "that is", "who is"],
        pronunciation: "DIS IS",
        tip: "Suaviza la d inicial como la de «nada» y haz vibrar la garganta en la s final de las dos palabras.",
        translation: "esta es",
        word: "this is",
      }),
    })),
    kind: "vocabulary",
    text: "DIS IS",
  }),
  respelled({
    id: "fr-en-respelling-ch-read-as-sh",
    input: RESPELLING_LESSONS.frenchToEnglish,
    pronunciation: "CHIP",
    word: "cheap",
  }),
  respelled({
    id: "fr-en-respelling-u-read-as-french-u",
    input: RESPELLING_LESSONS.frenchToEnglish,
    pronunciation: "CHUZ",
    word: "shoes",
  }),
  respelled({
    id: "de-en-respelling-w-read-as-v",
    input: RESPELLING_LESSONS.germanToEnglish,
    pronunciation: "ai WÖRK",
    word: "I work",
  }),
  slip({
    id: "de-en-respelling-tip-excuses-w",
    input: plantSlip(RESPELLING_LESSONS.germanToEnglish, (lesson) => ({
      ...lesson,
      words: [
        ...patchAt(lesson.words.slice(0, 1), 0, {
          pronunciation: "AI WÖRK",
          tip: "Runde bei „work“ die Lippen für das englische W.",
        }),
        ...patchAt(lesson.words.slice(1), 0, {
          pronunciation: "WÄ-ri WÄLL",
          tip: "Runde bei „well“ die Lippen für das englische W.",
        }),
      ],
    })),
    kind: "vocabulary",
    text: "AI WÖRK",
  }),
  respelled({
    id: "tr-en-respelling-j-read-as-zh",
    input: RESPELLING_LESSONS.turkishToEnglish,
    pronunciation: "JEM",
    word: "jam",
  }),
  respelled({
    id: "ja-en-respelling-seat-read-as-sheet",
    input: RESPELLING_LESSONS.japaneseToEnglish,
    pronunciation: "ディス シート",
    word: "this seat",
  }),
  respelled({
    id: "pt-ja-respelling-h-read-as-silent",
    input: RESPELLING_LESSONS.portugueseToJapanese,
    pronunciation: "hai",
    word: "はい",
  }),
  respelled({
    id: "pl-ja-respelling-w-read-as-v",
    input: RESPELLING_LESSONS.polishToJapanese,
    pronunciation: "kon-ni-ci-wa",
    word: "こんにちは",
  }),
  respelled({
    id: "en-de-respelling-keeps-german-letters",
    input: RESPELLING_LESSONS.englishToGerman,
    pronunciation: "TSCHÜSS",
    word: "tschüss",
  }),
  respelled({
    id: "en-de-respelling-ch-read-as-church",
    input: RESPELLING_LESSONS.englishToGerman,
    pronunciation: "NICHT",
    word: "nicht",
  }),
  respelled({
    id: "en-ru-respelling-follows-the-letters",
    input: RESPELLING_LESSONS.englishToRussian,
    pronunciation: "khoh-roh-SHOH",
    word: "хорошо",
  }),
];
