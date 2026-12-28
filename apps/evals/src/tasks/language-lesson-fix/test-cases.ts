import { type TestCase } from "@/lib/types";
import { type FixLanguageLessonParams } from "@zoonk/ai/tasks/language/language-lesson";
import { listLanguageReviewScreens } from "@zoonk/core/library/language/_utils/language-review-screens";
import { DUTCH_LESSONS } from "../language-lesson-check/dutch-lessons";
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
  | { gone: string; item: Item | "description"; wanted?: string }
  | { kept: string };

const { italianFurniture, italianGreetings, italianPastWeather, spanishSlowly, swedishNames } =
  LANGUAGE_LESSONS;

function toInput(
  { lesson, writer }: LanguageLessonCheckInput,
  ...problems: { screen: number | null; text: string }[]
): LanguageLessonFixInput {
  const screens = listLanguageReviewScreens({
    content: lesson,
    learnerLanguage: writer.learnerLanguage,
    targetLanguage: writer.targetLanguage,
  });

  return {
    ...writer,
    lesson,
    lessonDescription: lesson.description,
    problems: problems.map(({ screen, text }) => ({ problem: text, screen, source: "review" })),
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
  {
    expected: {
      gone: "vandaan",
      item: { field: "template", index: 0, list: "practice" },
      wanted: "[BLANK] België",
    },
    id: "en-nl-origin-wrong-blank-among-other-findings",
    origin: "production",
    userInput: toInput(
      DUTCH_LESSONS.sayingOrigin,
      {
        screen: 0,
        text: "The respelling “WAHR KOMT uu vahn-DAHN” comes out as /wɑɹ kɑmt u vɑnˈdɑn/ when its reader says it, but the word is /ʋaːr kɔmt y vɑnˈdaːn/. Fix: Write “WAHR KAWMT oo vahn-DAHN”, and keep the tip in line with it.",
      },
      {
        screen: 1,
        text: "The respelling “IK KOM owt” comes out as /ɪk kɑm aʊt/ when its reader says it, but the word is /ɪk kɔm œyt/. Fix: Write “IK KAWM owt”, and keep the tip in line with it.",
      },
      {
        screen: 9,
        text: "The template “Ik kom [BLANK] België vandaan” produces “Ik kom uit België vandaan,” which is not correct standard Dutch: “vandaan” goes with “waar” in the question, not with “uit” + a country in the answer. It also contradicts screen 9 (“Ik kom uit Nederland”). Fix: Change the template to “Ik kom [BLANK] België” and the question to “Complete the sentence to say you’re from Belgium,” so that “uit” is the only right option (“Ik kom naar België” would otherwise also be grammatical).",
      },
      {
        screen: 14,
        text: "The cue “Thank Sam politely.” also accepts another natural reply from the bank: “Dank u” (leaving out “wel”) is a correct, polite thank-you, but it would be marked wrong. Thanking Sam with “Dank u wel” also doesn’t fit as a response to “Ik kom uit België,” which is just an answer to a small-talk question. Fix: Replace the reply with one that fits the exchange, such as the cue “Tell Sam you come from the Netherlands, in a complete sentence.” with the answer “Ik kom uit Nederland” and matching tiles and explanation.",
      },
    ),
  },
  {
    expected: { gone: "Kun je", item: "description", wanted: "repeat" },
    id: "en-nl-repeat-description-names-untaught-phrase",
    origin: "production",
    userInput: toInput(DUTCH_LESSONS.askingToRepeat, {
      screen: null,
      text: "The lesson description says “Kun je dat herhalen? helps you ask for a repeat, with kun before je in the question,” but no screen teaches “kun je”; every screen teaches the polite “Kunt u dat herhalen?”, and “kun” appears only as a wrong tile. Fix: Change the description to “Kunt u dat herhalen? helps you politely ask for a repeat, with kunt before u in the question.”",
    }),
  },
];
