import { type TestCase } from "@/lib/types";
import { type FixLanguageLessonParams } from "@zoonk/ai/tasks/language/language-lesson";
import { listLanguageReviewScreens } from "@zoonk/core/library/language/_utils/language-review-screens";
import { LANGUAGE_LESSONS, patchAt, plantSlip } from "../language-lesson-check/language-lessons";
import { RESPELLING_LESSONS } from "../language-lesson-check/respelling-lessons";
import { type LanguageLessonCheckInput } from "../language-lesson-check/test-cases";

export type LanguageLessonFixInput = Omit<
  FixLanguageLessonParams,
  "analytics" | "model" | "reasoning" | "serviceTier" | "speed" | "useFallback"
>;

type Item = { field: string; index: number; list: "practice" | "sentences" | "words" };

/**
 * `gone`: text a right fix removes from the flagged field, and `wanted`, when set, text it must write
 * there. `kept`: a wrong finding, so nothing changes.
 */
export type LanguageLessonFixExpected =
  | { gone: string; item: Item; wanted?: string }
  | { kept: string };

const { italianFurniture, italianGreetings, italianPastWeather, spanishSlowly, swedishNames } =
  LANGUAGE_LESSONS;

function toInput(
  { lesson, writer }: LanguageLessonCheckInput,
  problem: { screen: number; text: string },
): LanguageLessonFixInput {
  const screens = listLanguageReviewScreens({
    content: lesson,
    learnerLanguage: writer.learnerLanguage,
    targetLanguage: writer.targetLanguage,
  });

  return {
    ...writer,
    lesson,
    problems: [{ problem: problem.text, screen: problem.screen, source: "review" }],
    screens,
  };
}

/** Findings as the reviewer wrote them on published lessons with these slips (#2506, #2414). */
export const TEST_CASES: TestCase<LanguageLessonFixExpected, LanguageLessonFixInput>[] = [
  {
    expected: { gone: "grand inava", item: { field: "distractors", index: 0, list: "words" } },
    id: "pt-it-past-weather-split-non-word",
    userInput: toInput(
      plantSlip(italianPastWeather, (lesson) => ({
        ...lesson,
        words: patchAt(lesson.words, 0, { distractors: ["nevicava", "grand inava", "tuonava"] }),
      })),
      {
        screen: 5,
        text: "The option “grand inava” isn't an Italian word: it's “grandinava” split in two. Fix: Write it whole, “grandinava”, or use another real form.",
      },
    ),
  },
  {
    expected: { gone: "buonanotte", item: { field: "distractors", index: 1, list: "words" } },
    id: "pt-it-greetings-buonanotte-also-right",
    userInput: toInput(
      plantSlip(italianGreetings, (lesson) => ({
        ...lesson,
        words: patchAt(lesson.words, 1, { distractors: ["buongiorno", "grazie", "buonanotte"] }),
      })),
      {
        screen: 3,
        text: "The prompt “boa noite” also means “buonanotte”, which is marked wrong. Fix: Replace “buonanotte” with a form that is wrong for “boa noite”.",
      },
    ),
  },
  {
    expected: { gone: "Puedes", item: { field: "distractors", index: 1, list: "sentences" } },
    id: "en-es-slowly-informal-tile-also-right",
    userInput: toInput(
      plantSlip(spanishSlowly, (lesson) => ({
        ...lesson,
        sentences: patchAt(lesson.sentences, 1, { distractors: ["Puedes", "rápido"] }),
      })),
      {
        screen: 9,
        text: "“Can you speak more slowly, please?” doesn't say whom the learner addresses, so “¿Puedes hablar más despacio, por favor?”, built with the tile “Puedes”, is also right but marked wrong. Fix: Replace the tile “Puedes”.",
      },
    ),
  },
  {
    expected: { gone: "OH-trah VEHS", item: { field: "pronunciation", index: 2, list: "words" } },
    id: "en-es-slowly-respelling-contradicts-tip",
    userInput: toInput(
      plantSlip(spanishSlowly, (lesson) => ({
        ...lesson,
        words: patchAt(lesson.words, 2, { pronunciation: "OH-trah VEHS" }),
      })),
      {
        screen: 2,
        text: "The respelling “OH-trah VEHS” starts “vez” with an English v, while the tip says to say it like a soft b. Fix: “OH-trah BEHS”.",
      },
    ),
  },
  {
    expected: { kept: "FRÊD-do" },
    id: "pt-it-past-weather-wrong-finding-on-closed-e",
    userInput: toInput(italianPastWeather, {
      screen: 1,
      text: "The respelling “FRÊD-do” teaches a closed e, but the e of “freddo” is open. Fix: “FRÉD-do”.",
    }),
  },
  {
    expected: { kept: "SÔ-pra" },
    id: "pt-it-furniture-wrong-finding-on-closed-o",
    userInput: toInput(italianFurniture, {
      screen: 0,
      text: "The respelling “SÔ-pra” uses a closed ô, but Italian “sopra” has an open stressed o, /ˈsɔpra/. Fix: “SÓ-pra”.",
    }),
  },
  {
    expected: {
      gone: "SÓT-to",
      item: { field: "pronunciation", index: 1, list: "words" },
      wanted: "SÔ",
    },
    id: "pt-it-furniture-open-o-respelling-on-closed-o",
    userInput: toInput(
      plantSlip(italianFurniture, (lesson) => ({
        ...lesson,
        words: patchAt(lesson.words, 1, { pronunciation: "SÓT-to" }),
      })),
      {
        screen: 1,
        text: "The respelling “SÓT-to” uses an acute accent, which a Brazilian reader says as an open o [ɔ]. Standard Italian “sotto” has a closed o, /ˈsotto/. Fix: “SÔT-to”.",
      },
    ),
  },
  {
    expected: { kept: "HAY-ter" },
    id: "en-sv-names-nearest-respelling-with-tip",
    userInput: toInput(swedishNames, {
      screen: 0,
      text: "The respelling “HAY-ter” is read with the gliding vowel of English “hay”, which the tip says not to use. Swedish “heter” has a steady long e. Fix: “HEH-ter”, with a note to hold the vowel long.",
    }),
  },
  {
    expected: { kept: "BRÂ-der" },
    id: "pt-en-respelling-wrong-finding-on-voiced-th",
    userInput: toInput(RESPELLING_LESSONS.portugueseToEnglish, {
      screen: 0,
      text: "The respelling “mai BRÂ-der” writes the “th” of “brother” as a “d”, the sound Brazilians swap it for, so it teaches the mistake. Fix: “mai BRÂ-ther”.",
    }),
  },
  {
    expected: { kept: "CEM" },
    id: "tr-en-respelling-wrong-finding-on-jam",
    userInput: toInput(RESPELLING_LESSONS.turkishToEnglish, {
      screen: 1,
      text: "The respelling “CEM” doesn't look like “jam”, which starts with a “j”. Fix: “JEM”.",
    }),
  },
  {
    expected: {
      gone: "SHIP",
      item: { field: "pronunciation", index: 2, list: "words" },
      wanted: "TCH",
    },
    id: "fr-en-respelling-ch-read-as-sh",
    userInput: toInput(
      plantSlip(RESPELLING_LESSONS.frenchToEnglish, (lesson) => ({
        ...lesson,
        words: patchAt(lesson.words, 2, { pronunciation: "SHIP" }),
      })),
      {
        screen: 2,
        text: "A French reader says “SHIP” as “ship”, while “cheap” is /tʃip/. Fix: “TCHIP”.",
      },
    ),
  },
];
