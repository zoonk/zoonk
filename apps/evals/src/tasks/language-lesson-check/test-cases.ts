import { type TestCase } from "@/lib/types";
import {
  type LanguageLessonContent,
  type LanguageLessonInputs,
} from "@zoonk/ai/tasks/language/language-lesson";
import { type CheckLanguageLessonParams } from "@zoonk/ai/tasks/language/language-lesson-check";
import { listLanguageReviewScreens } from "@zoonk/core/library/language/_utils/language-review-screens";
import { type LessonQualityCheckExpected } from "../lesson-quality-check/test-cases";
import { LANGUAGE_LESSONS, patchAt, plantSlip } from "./language-lessons";

/** `earlierReview` makes it the check of a fixed lesson. */
export type LanguageLessonCheckInput = {
  earlierReview?: CheckLanguageLessonParams["earlierReview"];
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
      text: "Sí, gracias",
      translation: "Yes, thank you",
      why: "This doesn't say what you need or ask for help.",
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

/**
 * The check of a fixed lesson after its writer followed one finding: `screens` are 1-based, as the
 * reviewer numbers them.
 */
function afterFix(
  input: LanguageLessonCheckInput,
  { problem, screens }: { problem: string; screens: number[] },
): LanguageLessonCheckInput {
  const [first = 1] = screens;
  const changedScreens = screens.map((screen) => screen - 1);

  return {
    ...input,
    earlierReview: { changedScreens, problems: [{ problem, screen: first - 1, source: "review" }] },
  };
}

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
  clean(
    "pt-it-furniture-recheck-after-closed-o-fix",
    afterFix(italianFurniture, {
      problem:
        "The respelling “SÓT-to” teaches an open o, but “sotto” has a closed o, /ˈsotto/. Fix: “SÔT-to”.",
      screens: [screenOf(italianFurniture, "vocabulary", "SÔT-to")],
    }),
  ),
  clean(
    "en-sv-names-recheck-after-other-fix",
    afterFix(swedishNames, {
      problem:
        "The option “är” may also fit “is called”. Fix: Replace it with a form that is wrong there.",
      screens: [screenOf(swedishNames, "translation", "is called")],
    }),
  ),
  {
    expected: {
      screen: screenOf(italianFurniture, "reading", "Il gatto è sotto il letto"),
      verdict: "fail",
    },
    id: "pt-it-furniture-recheck-summary-quotes-replaced-sentence",
    userInput: afterFix(
      plantSlip(italianFurniture, (lesson) => ({
        ...lesson,
        practice: patchAt(lesson.practice, 0, {
          question: "O gato está embaixo do sofá. Complete.",
          template: "Il gatto è [BLANK] il divano.",
        }),
        sentences: patchAt(lesson.sentences, 1, {
          sentence: "Il gatto è sotto il divano",
          translation: "O gato está embaixo do sofá",
          translationDistractors: ["em cima", "mesa"],
        }),
      })),
      {
        problem:
          "“Il gatto è sotto il letto” repeats the bed from the word cards, so learners build it by memory. Fix: Use another piece of furniture.",
        screens: [
          screenOf(italianFurniture, "reading", "Il gatto è sotto il letto"),
          screenOf(italianFurniture, "fillBlank", "Il gatto è [BLANK] il letto"),
        ],
      },
    ),
  },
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
    id: "pt-it-past-weather-split-non-word",
    input: plantSlip(italianPastWeather, (lesson) => ({
      ...lesson,
      practice: patchAt(lesson.practice, 0, { distractors: ["piove", "grand inava"] }),
    })),
    kind: "fillBlank",
    text: "grand inava",
  }),
];
