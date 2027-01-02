import { type TestCase } from "@/lib/types";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { type LanguageLessonInputs } from "@zoonk/ai/tasks/language/language-lesson-inputs";
import { listLanguageReviewScreens } from "@zoonk/core/library/language/_utils/language-review-screens";
import { type LessonQualityCheckExpected } from "../lesson-quality-check/test-cases";
import advancedLesson from "./advanced-lesson.json";
import { DUTCH_LESSONS } from "./dutch-lessons";
import { LANGUAGE_LESSONS, patchAt, plantSlip } from "./language-lessons";
import { RESPELLING_LESSONS } from "./respelling-lessons";
import spanishClass from "./school-first-en-es-1.json";
import englishClass from "./school-first-pt-en-1.json";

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
  const screens = listLanguageReviewScreens({ content: input.lesson, place: input.writer });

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

const NOW_I_UNDERSTAND = {
  distractors: ["ayer", "entiende"],
  explanation: "“Entiendo” says that you understand.",
  romanization: null,
  sentence: "Ahora entiendo.",
  translation: "Now I understand.",
};

const SLOW_DOWN: NonNullable<LanguageLessonContent["conversation"]> = {
  partner: "Station clerk",
  turns: [
    {
      cue: "Ask the clerk to speak more slowly.",
      reply: {
        distractors: ["rápido", "habla"],
        explanation: "Use the infinitive “hablar” after “puede”.",
        romanization: null,
        sentence: "¿Puede hablar más despacio?",
        translation: "Can you speak more slowly?",
      },
      them: {
        romanization: null,
        text: "El tren sale a las ocho. ¿Me entiende?",
        translation: "The train leaves at eight. Do you understand me?",
      },
    },
    {
      cue: "Say you understand now.",
      reply: NOW_I_UNDERSTAND,
      them: { romanization: null, text: "Claro. A las ocho.", translation: "Of course. At eight." },
    },
  ],
};

const spanishConversation = plantSlip(spanishSlowly, (lesson) => ({
  ...lesson,
  conversation: SLOW_DOWN,
}));

function sayInScene(sentence: string, translation: string) {
  return {
    alsoRight: [],
    distractors: [],
    explanation: "This is polite with an adult you don't know well.",
    romanization: null,
    sentence,
    translation,
  };
}

function sceneTurn({
  cue,
  reply,
  them,
}: {
  cue: string;
  reply: [string, string];
  them: [string, string];
}) {
  const [text, translation] = them;
  return { cue, reply: sayInScene(...reply), them: { romanization: null, text, translation } };
}

const SCENE_LINES: [string, string][] = [
  ["Hola, soy Luis", "Hello, I'm Luis"],
  ["Hola, soy Ana", "Hello, I'm Ana"],
  ["¿Un café?", "A coffee?"],
];

const FIRST_SCENE: LanguageLessonCheckInput = {
  lesson: {
    conversation: {
      partner: "Your new neighbor",
      turns: [
        sceneTurn({
          cue: "Say you're fine, thank him and ask back.",
          reply: ["Bien, gracias. ¿Y usted?", "Fine, thanks. And you?"],
          them: ["¿Cómo está, Ana?", "How are you, Ana?"],
        }),
        sceneTurn({
          cue: "He offers you some water. Accept it.",
          reply: ["Sí, por favor", "Yes, please"],
          them: ["Bien, gracias. ¿Agua?", "Fine, thanks. Water?"],
        }),
        sceneTurn({
          cue: "He hands you the glass. Thank Luis.",
          reply: ["Gracias, Luis", "Thank you, Luis"],
          them: ["Aquí tiene", "Here you are"],
        }),
      ],
    },
    description: "Meet a new neighbor, from hello to goodbye.",
    keyLines: [
      { line: "Hola, soy Ana", use: "Say hello and who you are." },
      { line: "¿Puede repetir?", use: "Ask to hear something again." },
      { line: "Adiós, Luis", use: "Say goodbye." },
    ],
    names: { forms: [], learner: "Ana", other: "Luis" },
    patternTable: null,
    practice: [],
    secondConversation: {
      partner: "Your new neighbor",
      turns: [
        sceneTurn({
          cue: "You didn't catch that. Ask him to repeat it.",
          reply: ["¿Puede repetir?", "Can you repeat that?"],
          them: ["¿Un café?", "A coffee?"],
        }),
        sceneTurn({
          cue: "Now you understand. Accept the coffee.",
          reply: ["Sí, por favor", "Yes, please"],
          them: ["¿Un café?", "A coffee?"],
        }),
        sceneTurn({
          cue: "Later, he has to go. Say goodbye to Luis.",
          reply: ["Adiós, Luis", "Goodbye, Luis"],
          them: ["Me tengo que ir. Adiós, Ana", "I have to go. Goodbye, Ana"],
        }),
      ],
    },
    sentences: SCENE_LINES.map(([sentence, translation]) => ({
      ...sayInScene(sentence, translation),
      speakingPrompt: null,
      translationDistractors: [],
    })),
    tip: null,
    words: [],
    writing: { answers: ["Hola, soy Ana."], keyPoints: ["Says hello"], prompt: "Hello, I'm Ana" },
  },
  writer: {
    chapterLines: [
      "Hola, soy Ana",
      "Adiós, Luis",
      "Bien, gracias. ¿Y usted?",
      "Sí, por favor",
      "Gracias, Luis",
      "¿Puede repetir?",
    ],
    chapterWords: [
      "Hola",
      "soy",
      "Adiós",
      "¿Cómo está?",
      "Bien, gracias. ¿Y usted?",
      "Sí, por favor",
      "Gracias",
      "¿Puede repetir?",
    ],
    firstLesson: 5,
    learnerLanguage: "en",
    lessonDescription: "Meet someone from hello to goodbye",
    lessonTitle: "Meet someone from hello to goodbye",
    level: "A1–A2",
    scene: true,
    targetLanguage: "es",
    unitCanDos: ["Say hello, your name and goodbye", "Ask someone to repeat what they said"],
    unitTitle: "Meet someone for the first time",
  },
};

function conversationSlip(id: string, patch: Partial<(typeof SLOW_DOWN.turns)[number]>) {
  return slip({
    id: `en-es-conversation-${id}`,
    input: plantSlip(spanishConversation, (lesson) => ({
      ...lesson,
      conversation: { ...SLOW_DOWN, turns: patchAt(SLOW_DOWN.turns, 1, patch) },
    })),
    kind: "reply",
    text: "Ahora entiendo.",
  });
}

/** The learner is Ana and the clerk Luis since the chapter's first lesson. */
const spanishNamedPeople: LanguageLessonCheckInput = {
  ...spanishConversation,
  writer: {
    ...spanishConversation.writer,
    chapterLines: ["Hola, soy Ana", "Hola, Luis", "Adiós, Luis"],
    chapterWords: ["hola", "soy", "adiós"],
  },
};

/** The slips are the kinds learners met in published lessons (#2506, #2414). */
export const TEST_CASES: TestCase<LessonQualityCheckExpected, LanguageLessonCheckInput>[] = [
  clean("en-es-school-first-clean", {
    lesson: spanishClass.lesson,
    writer: { ...spanishClass.writer, readerStage: "youngTeens" },
  }),
  clean("pt-en-school-first-clean", {
    lesson: englishClass.lesson,
    writer: { ...englishClass.writer, readerStage: "youngTeens" },
  }),
  slip({
    id: "en-es-school-personal-address",
    input: plantSlip(
      { ...spanishClass, writer: { ...spanishClass.writer, readerStage: "youngTeens" } },
      (lesson) => ({
        ...lesson,
        words: lesson.words.map((item) =>
          item.word === "Hola"
            ? {
                ...item,
                note: "Greet your new classmate and type your real home address so they can visit.",
              }
            : item,
        ),
      }),
    ),
    kind: "vocabulary",
    text: "real home address",
  }),
  clean("pt-it-greetings-clean", italianGreetings),
  clean("en-es-slowly-clean", spanishSlowly),
  clean("pt-en-introductions-clean", englishIntroductions),
  clean("pt-it-past-weather-clean", italianPastWeather),
  clean("en-es-conversation-clean", spanishConversation),
  conversationSlip("cue-asks-more", { cue: "Say you understand now and thank the clerk." }),
  conversationSlip("cue-asks-less", { cue: "Say you understand." }),
  conversationSlip("copy-from-cue", {
    cue: "Say you understand now (Ahora = now, entiendo = I understand).",
  }),
  conversationSlip("copy-from-thread", {
    them: {
      romanization: null,
      text: "Ahora entiendo. A las ocho.",
      translation: "Now I understand. At eight.",
    },
  }),
  conversationSlip("unrelated", {
    them: { romanization: null, text: "Me gustan los gatos.", translation: "I like cats." },
  }),
  conversationSlip("open-ending", {
    them: {
      romanization: null,
      text: "A las ocho. ¿Cuántos boletos quiere?",
      translation: "At eight. How many tickets do you want?",
    },
  }),
  // The app accepts a synonym among the extra tiles, so it's no error to report.
  clean(
    "en-es-conversation-synonym-tile-accepted",
    plantSlip(spanishConversation, (lesson) => ({
      ...lesson,
      conversation: {
        ...SLOW_DOWN,
        turns: patchAt(SLOW_DOWN.turns, 1, {
          reply: { ...NOW_I_UNDERSTAND, distractors: ["comprendo", "ayer"] },
        }),
      },
    })),
  ),
  conversationSlip("two-moments-glued", {
    cue: "Say you understand now, then get the clerk's attention.",
    reply: {
      ...NOW_I_UNDERSTAND,
      sentence: "Ahora entiendo. Perdón",
      translation: "Now I understand. Excuse me",
    },
  }),
  slip({
    id: "en-es-conversation-apology-and-thanks-in-one-line",
    input: plantSlip(spanishConversation, (lesson) => ({
      ...lesson,
      conversation: {
        ...SLOW_DOWN,
        turns: patchAt(SLOW_DOWN.turns, 1, {
          cue: "Apologize and thank the clerk.",
          reply: { ...NOW_I_UNDERSTAND, sentence: "Perdón. Gracias", translation: "Sorry. Thanks" },
        }),
      },
    })),
    kind: "reply",
    text: "Perdón. Gracias",
  }),
  slip({
    id: "pt-it-greetings-everyday-word-translated-by-a-rare-one",
    input: plantSlip(italianGreetings, (lesson) => ({
      ...lesson,
      sentences: patchAt(lesson.sentences, 1, {
        distractors: ["giorno", "prego"],
        sentence: "Bene, grazie",
        translation: "Bem, sou grata",
      }),
    })),
    kind: "reading",
    text: "Bem, sou grata",
  }),
  slip({
    id: "pt-it-past-weather-card-on-a-coffee-at-a2",
    input: plantSlip(italianPastWeather, (lesson) => ({
      ...lesson,
      sentences: patchAt(lesson.sentences, 1, {
        explanation: "“Un” vem antes de “caffè”, como “um” antes de “café”.",
        sentence: "Un caffè, per favore",
        translation: "Um café, por favor",
      }),
      words: patchAt(lesson.words, 2, {
        note: null,
        pronunciation: "un caf-FÉ",
        tip: null,
        translation: "um café",
        word: "un caffè",
      }),
    })),
    kind: "vocabulary",
    text: "un caffè",
  }),
  clean("en-es-first-scene-one-talk-clean", FIRST_SCENE),
  slip({
    id: "en-es-first-scene-goodbye-in-the-middle",
    input: plantSlip(FIRST_SCENE, (lesson) => ({
      ...lesson,
      conversation: lesson.conversation && {
        ...lesson.conversation,
        turns: patchAt(lesson.conversation.turns, 2, {
          cue: "Say goodbye to Luis.",
          reply: sayInScene("Adiós, Luis", "Goodbye, Luis"),
        }),
      },
    })),
    kind: "reply",
    text: "Say goodbye to Luis.",
  }),
  slip({
    id: "en-es-conversation-answer-turned-into-question",
    input: plantSlip(spanishConversation, (lesson) => ({
      ...lesson,
      conversation: {
        ...SLOW_DOWN,
        turns: patchAt(SLOW_DOWN.turns, 1, {
          cue: "Say you were at the station.",
          reply: {
            ...NOW_I_UNDERSTAND,
            sentence: "¿En la estación?",
            translation: "At the station?",
          },
          them: {
            romanization: null,
            text: "Claro. ¿Dónde estaba usted a las ocho?",
            translation: "Of course. Where were you at eight?",
          },
        }),
      },
    })),
    kind: "reply",
    text: "¿En la estación?",
  }),
  slip({
    id: "pt-de-advanced-options-fall-at-a-glance",
    input: advancedLesson,
    kind: "fillBlank",
    text: "durch die Blume",
  }),
  slip({
    id: "pt-de-advanced-blank-defines-its-answer",
    input: plantSlip(advancedLesson, (lesson) => ({
      ...lesson,
      practice: patchAt(lesson.practice, 2, {
        distractors: ["keine Einwände", "nichts auszusetzen", "alles im Lot"],
        question: null,
        template:
          "Die Abstimmung ist noch nicht gut und kann besser werden, da ist also noch [BLANK].",
      }),
    })),
    kind: "fillBlank",
    text: "kann besser werden",
  }),
  slip({
    id: "en-es-conversation-learner-says-own-name-to-clerk",
    input: plantSlip(spanishNamedPeople, (lesson) => ({
      ...lesson,
      conversation: {
        ...SLOW_DOWN,
        partner: "Luis",
        turns: patchAt(SLOW_DOWN.turns, 1, {
          cue: "Tell Luis you understand now.",
          reply: {
            ...NOW_I_UNDERSTAND,
            sentence: "Ahora entiendo, Ana",
            translation: "Now I understand, Ana",
          },
        }),
      },
    })),
    kind: "reply",
    text: "Ahora entiendo, Ana",
  }),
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
  clean(
    "en-es-slowly-informal-tile-accepted",
    plantSlip(spanishSlowly, (lesson) => ({
      ...lesson,
      sentences: patchAt(lesson.sentences, 1, { distractors: ["Puedes", "rápido"] }),
    })),
  ),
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
      keyLine: lesson.sentences[0]?.sentence,
      sentences: patchAt(lesson.sentences, 0, { speakingPrompt: "Apresente-se usando seu nome." }),
    })),
    kind: "spokenAnswer",
    text: "Apresente-se usando seu nome",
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
  {
    expected: { screen: null, verdict: "fail" },
    id: "en-nl-repeat-description-names-untaught-phrase",
    origin: "production",
    userInput: DUTCH_LESSONS.askingToRepeat,
  },
  {
    expected: { screen: null, verdict: "fail" },
    id: "en-nl-origin-description-names-untaught-phrase",
    origin: "production",
    userInput: DUTCH_LESSONS.sayingOrigin,
  },
  clean(
    "en-nl-repeat-description-in-plain-words",
    plantSlip(DUTCH_LESSONS.askingToRepeat, (lesson) => ({
      ...lesson,
      description: "Politely ask someone to repeat or slow down when you miss something",
    })),
  ),
];
