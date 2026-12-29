import { describe, expect, it } from "vitest";
import { anyOrder } from "../../_test-utils/any-order";
import { makeLessonWord } from "./_test-utils/lesson-word";
import {
  buildFillBlankOptions,
  buildSentenceWordOptions,
  buildWordBankOptions,
  listTargetBankWords,
  listVoicedBankWords,
} from "./build-word-bank-options";
import { type SerializedStep, readLineSounds } from "./prepare-lesson-data";
import { type DistractorWord } from "./translation-options";

type SerializedSentence = NonNullable<SerializedStep["sentence"]>;

const LANGUAGES = { language: "pt", targetLanguage: "de" };

function makeSentence(overrides: Partial<SerializedSentence> = {}): SerializedSentence {
  return {
    audioUrl: null,
    distractors: [],
    explanation: null,
    id: "sentence-1",
    ordersPending: false,
    otherSentenceOrders: [],
    otherTranslationOrders: [],
    readsItself: false,
    romanization: null,
    sentence: "Guten Morgen, Anna!",
    translation: "Bom dia, Anna!",
    translationDistractors: [],
    ...overrides,
  };
}

function makeStep(
  kind: "reading" | "listening",
  sentence: SerializedSentence,
): SerializedStep<"reading" | "listening"> {
  return {
    content: {},
    fillBlankOptions: [],
    id: `step-${kind}`,
    kind,
    matchColumnsRightItems: [],
    position: 0,
    readingPromptWords: [],
    sentence,
    sentenceWordOptions: [],
    translationOptions: [],
    vocabularyOptions: [],
    word: null,
    wordBankOptions: [],
  };
}

function makeDistractorWord(overrides: Partial<DistractorWord> = {}): DistractorWord {
  return { audioUrl: null, id: "distractor-1", romanization: null, word: "word", ...overrides };
}

const NO_WORDS = {
  distractorWords: [],
  lessonWords: [],
  lineSounds: new Map<string, string>(),
  sentenceWordMap: new Map(),
};

describe(buildWordBankOptions, () => {
  it("reading uses stored distractors only and removes phrases plus canonical collisions", () => {
    const options = buildWordBankOptions({
      ...NO_WORDS,
      languages: LANGUAGES,
      step: makeStep(
        "reading",
        makeSentence({
          distractors: ["Abend", "Guten", "Guten Tag", "Fenster"],
          sentence: "Guten Morgen, Anna!",
        }),
      ),
    });

    expect(anyOrder(options.map((option) => option.word))).toStrictEqual(
      anyOrder(["Guten", "Morgen,", "Anna!", "Abend", "Fenster"]),
    );
  });

  it("listening uses translation distractors and keeps metadata empty", () => {
    const options = buildWordBankOptions({
      ...NO_WORDS,
      distractorWords: [
        makeDistractorWord({ audioUrl: "/audio/noite.mp3", romanization: "noite", word: "noite" }),
      ],
      languages: LANGUAGES,
      lessonWords: [
        makeLessonWord({
          audioUrl: "/audio/bom.mp3",
          romanization: "bom",
          translation: "good",
          word: "Bom",
        }),
      ],
      step: makeStep(
        "listening",
        makeSentence({
          sentence: "Guten Tag, Lara.",
          translation: "Boa tarde, Lara.",
          translationDistractors: ["Bom", "noite", "cedo demais"],
        }),
      ),
    });

    expect(anyOrder(options.map((option) => option.word))).toStrictEqual(
      anyOrder(["Boa", "tarde,", "Lara.", "Bom", "noite"]),
    );

    expect(options.find((option) => option.word === "noite")).toStrictEqual({
      audioUrl: null,
      romanization: null,
      translation: null,
      word: "noite",
    });
  });

  it("splits a Japanese translation into phrases a learner can arrange", () => {
    const options = buildWordBankOptions({
      ...NO_WORDS,
      languages: { language: "ja", targetLanguage: "en" },
      step: makeStep(
        "listening",
        makeSentence({
          sentence: "I drink coffee every morning.",
          translation: "毎朝コーヒーを飲みます。",
          translationDistractors: ["紅茶を", "飲みました"],
        }),
      ),
    });

    expect(anyOrder(options.map((option) => option.word))).toStrictEqual(
      anyOrder(["毎朝", "コーヒーを", "飲みます。", "紅茶を", "飲みました"]),
    );
  });
});

describe("a tile's sound", () => {
  it("is the one its lesson's lines have, not one the shared word got in another lesson", () => {
    const line = { romanization: "yoroshiku onegaishimasu", sentence: "よろしく おねがいします" };
    const shared = makeDistractorWord({ romanization: "Onegai shimasu", word: "おねがいします" });

    const options = buildWordBankOptions({
      ...NO_WORDS,
      distractorWords: [shared],
      languages: { language: "en", targetLanguage: "ja" },
      lineSounds: readLineSounds([line]),
      step: makeStep("reading", makeSentence(line)),
    });

    expect(anyOrder(options.map((option) => option.romanization))).toStrictEqual(
      anyOrder(["yoroshiku", "onegaishimasu"]),
    );
  });

  it("is the one its own line has when another line reads the same character another way", () => {
    const other = { romanization: "Wǒ hái yào", sentence: "我 还 要" };
    const line = { romanization: "Qǐng huán shū", sentence: "请 还 书" };

    const sources = {
      ...NO_WORDS,
      languages: { language: "en", targetLanguage: "zh" },
      lineSounds: readLineSounds([other, line]),
    };

    const bank = buildWordBankOptions({
      ...sources,
      step: makeStep("reading", makeSentence(line)),
    });

    const words = buildSentenceWordOptions({ ...sources, language: "zh", ...line });

    expect(bank.find(({ word }) => word === "还")?.romanization).toBe("huán");
    expect(words.map(({ romanization }) => romanization)).toStrictEqual(["Qǐng", "huán", "shū"]);
  });

  it("is each of its own when a line says a character two ways", () => {
    const line = { romanization: "tā hái méi huán", sentence: "他 还 没 还" };

    const words = buildSentenceWordOptions({ ...NO_WORDS, language: "zh", ...line });

    expect(words.map(({ romanization }) => romanization)).toStrictEqual([
      "tā",
      "hái",
      "méi",
      "huán",
    ]);
  });
});

describe("word bank order", () => {
  it.each(Array.from({ length: 40 }, (_, index) => `step-${index}`))(
    "never lists the answer's words in their own order (%s)",
    (id) => {
      const step = {
        ...makeStep(
          "reading",
          makeSentence({ distractors: ["こんばんは"], sentence: "田中さん、おはようございます" }),
        ),
        id,
      };

      const bank = buildWordBankOptions({
        ...NO_WORDS,
        languages: { language: "en", targetLanguage: "ja" },
        step,
      }).map((option) => option.word);

      const answer = bank.filter((word) => word !== "こんばんは");

      expect(anyOrder(bank)).toStrictEqual(
        anyOrder(["田中さん、", "おはようございます", "こんばんは"]),
      );

      expect(answer).not.toStrictEqual(["田中さん、", "おはようございます"]);
    },
  );
});

describe(buildSentenceWordOptions, () => {
  it("hydrates multi-word lesson entries token by token", () => {
    const options = buildSentenceWordOptions({
      ...NO_WORDS,
      distractorWords: [],
      language: "ja",
      lessonWords: [
        makeLessonWord({ romanization: "ohayou gozaimasu", word: "おはよう ございます" }),
      ],
      romanization: null,
      sentence: "おはよう ございます",
      sentenceWordMap: new Map(),
    });

    expect(options).toStrictEqual([
      { audioUrl: null, romanization: "ohayou", translation: null, word: "おはよう" },
      { audioUrl: null, romanization: "gozaimasu", translation: null, word: "ございます" },
    ]);
  });

  it("keeps lesson-word translations when sentence metadata adds audio and romanization", () => {
    const options = buildSentenceWordOptions({
      ...NO_WORDS,
      distractorWords: [],
      language: "ru",
      lessonWords: [
        makeLessonWord({
          audioUrl: "/audio/privet.mp3",
          romanization: null,
          translation: "hello",
          word: "Привет",
        }),
      ],
      romanization: null,
      sentence: "Привет",
      sentenceWordMap: new Map([
        [
          "привет",
          {
            audioUrl: "/audio/privet-sentence.mp3",
            romanization: "privet",
            translation: "hello from sentence",
            word: "Привет",
          },
        ],
      ]),
    });

    expect(options).toStrictEqual([
      {
        audioUrl: "/audio/privet-sentence.mp3",
        romanization: "privet",
        translation: "hello",
        word: "Привет",
      },
    ]);
  });
});

describe(listTargetBankWords, () => {
  it("lists the words reading and fill-in-the-blank tiles show, without the punctuation around them", () => {
    const words = listTargetBankWords({
      sentences: new Map([
        ["read", { distractors: ["Agua", "dónde estás"], sentence: "¿Dónde está el baño?" }],
        ["heard", { distractors: ["onde"], sentence: "Onde fica o banheiro?" }],
      ]),
      steps: [
        { content: {}, kind: "reading", sentenceId: "read" },
        {
          content: {
            answers: ["l'eau"],
            distractors: ["le eau", "de l'eau"],
            feedback: "Eau commence par une voyelle.",
            template: "Je bois [BLANK].",
          },
          kind: "fillBlank",
          sentenceId: null,
        },
        { content: {}, kind: "listening", sentenceId: "heard" },
      ],
    });

    expect(words).toStrictEqual([
      "Dónde",
      "está",
      "el",
      "baño",
      "Agua",
      "l'eau",
      "le eau",
      "de l'eau",
    ]);
  });

  it("voices only reading tiles, never fill-in-the-blank options, which are wrong forms on purpose", () => {
    const words = listVoicedBankWords({
      sentences: new Map([["read", { distractors: ["Na"], sentence: "Do widzenia, pani Anno." }]]),
      steps: [
        { content: {}, kind: "reading", sentenceId: "read" },
        {
          content: {
            answers: ["Do widzenia"],
            distractors: ["Na widzenia", "Do widzieć"],
            feedback: "“Do widzenia” is the polite goodbye.",
            template: "[BLANK], pani Anno",
          },
          kind: "fillBlank",
          sentenceId: null,
        },
      ],
    });

    expect(words).toStrictEqual(["Do", "widzenia", "pani", "Anno", "Na"]);
  });

  it.each([
    { distractors: [], language: "es", sentence: "¿Dónde está el baño?" },
    { distractors: [], language: "ja", sentence: "駅はどこですか？" },
    { distractors: [], language: "th", sentence: "ผมชอบกินข้าวมาก" },
    { distractors: ["Işıklar"], language: "tr", sentence: "Işık yanıyor" },
  ])(
    "gives each $language reading tile the audio saved for its own word",
    ({ distractors, language, sentence }) => {
      const read = makeSentence({ distractors, sentence });
      const step = makeStep("reading", read);

      const words = listTargetBankWords({
        sentences: new Map([[read.id, read]]),
        steps: [{ ...step, sentenceId: read.id }],
      });

      const saved = words.map((word, index) =>
        makeDistractorWord({ audioUrl: `/audio/${index}.mp3`, id: String(index), word }),
      );

      const options = buildWordBankOptions({
        ...NO_WORDS,
        distractorWords: saved,
        languages: { language: "pt", targetLanguage: language },
        step,
      });

      expect(anyOrder(options.map((option) => option.audioUrl))).toStrictEqual(
        anyOrder(saved.map((word) => word.audioUrl)),
      );
    },
  );
});

describe(buildFillBlankOptions, () => {
  it("plays no clip on any tile, since a voice can say a wrong form as the right one, and keeps romanization with the step's own first", () => {
    const step: SerializedStep = {
      ...makeStep("reading", makeSentence()),
      content: {
        answers: ["食べます"],
        distractors: ["飲みます"],
        feedback: "パンは食べるものです。",
        romanizations: { 飲みます: "nomimasu" },
        template: "パンを[BLANK]",
      },
      kind: "fillBlank",
      sentence: null,
    };

    const options = buildFillBlankOptions({
      ...NO_WORDS,
      distractorWords: [
        makeDistractorWord({
          audioUrl: "/audio/taberu.mp3",
          romanization: "tabemasu",
          word: "食べます",
        }),
        makeDistractorWord({
          audioUrl: "/audio/nomu.mp3",
          id: "2",
          romanization: "nomu",
          word: "飲みます",
        }),
      ],
      language: "ja",
      lessonWords: [],
      sentenceWordMap: new Map(),
      step,
    });

    expect(anyOrder(options)).toStrictEqual(
      anyOrder([
        { audioUrl: null, romanization: "tabemasu", translation: null, word: "食べます" },
        { audioUrl: null, romanization: "nomimasu", translation: null, word: "飲みます" },
      ]),
    );
  });
});
