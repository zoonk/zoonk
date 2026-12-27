import { describe, expect, it, vi } from "vitest";
import { anyOrder } from "../../_test-utils/any-order";
import { makeLessonWord } from "./_test-utils/lesson-word";
import {
  type TranslationOption,
  type WordBankOption,
  serializeExerciseSteps,
  withTileWords,
} from "./prepare-lesson-data";

type SerializeInput = Parameters<typeof serializeExerciseSteps>[0];
type Resources = SerializeInput["resources"];
type StepInput = SerializeInput["steps"][number];
type WordInput = NonNullable<StepInput["word"]>;
type SentenceInput = NonNullable<StepInput["sentence"]>;
type DistractorWordInput = Resources["distractorWords"][number];

const alphabetContent = {
  audioText: "a",
  audioUrl: null,
  forms: [{ label: "Uppercase", symbol: "A" }],
  pronunciation: "ah",
  readingAid: "a",
  symbol: "a",
};

function makeSentence(overrides: Partial<SentenceInput> = {}): SentenceInput {
  return {
    audioUrl: null,
    distractors: [],
    explanation: null,
    id: "1",
    ordersPending: false,
    otherSentenceOrders: [],
    otherTranslationOrders: [],
    romanization: null,
    sentence: "sentence",
    translation: "translation",
    translationDistractors: [],
    ...overrides,
  };
}

function makeDistractorWord(overrides: Partial<DistractorWordInput> = {}): DistractorWordInput {
  return { audioUrl: null, id: "1", romanization: null, word: "word", ...overrides };
}

function makeStep(overrides: Partial<StepInput> = {}): StepInput {
  return {
    content: alphabetContent,
    id: "1",
    kind: "alphabet",
    position: 0,
    sentence: null,
    word: null,
    ...overrides,
  };
}

function wordOption(word: string, metadata: Partial<WordBankOption> = {}): WordBankOption {
  return { audioUrl: null, romanization: null, translation: null, word, ...metadata };
}

function translationOption(
  option: Pick<TranslationOption, "id" | "word"> & Partial<TranslationOption>,
): TranslationOption {
  return { audioUrl: null, romanization: null, ...option };
}

function serialize({ steps, ...resources }: Partial<Resources> & { steps: StepInput[] }) {
  return serializeExerciseSteps({
    languages: { language: "pt", targetLanguage: "en" },
    resources: { distractorWords: [], lessonSentences: [], lessonWords: [], ...resources },
    steps,
  });
}

function serializeTranslation(word: WordInput, distractorWords: DistractorWordInput[] = []) {
  return serialize({
    distractorWords,
    steps: [makeStep({ content: {}, id: "11", kind: "translation", word })],
  });
}

describe(serializeExerciseSteps, () => {
  it("parses exercise content and filters steps that are not exercises", () => {
    const result = serialize({
      steps: [
        makeStep({ id: "42", position: 3 }),
        makeStep({
          content: { text: "Hello world", title: "Intro" },
          id: "2",
          kind: "explanation",
        }),
        makeStep({
          content: { text: "Hello", title: "Intro", variant: "text" },
          id: "3",
          kind: "static",
        }),
        makeStep({ id: "4", kind: "not-supported" }),
      ],
    });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: "42", kind: "alphabet", position: 3 });
    expect(result[0]?.content).toStrictEqual(alphabetContent);
  });

  it("drops exercises whose content does not match the content contract", () => {
    const result = serialize({
      steps: [makeStep({ content: {}, id: "1" }), makeStep({ id: "2" })],
    });

    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe("2");
  });

  it("populates fillBlankOptions and matchColumnsRightItems", () => {
    const result = serialize({
      steps: [
        makeStep({
          content: {
            answers: ["sky"],
            distractors: ["ground"],
            feedback: "The sky is blue",
            romanizations: { ground: "ground-rom" },
            template: "The ___ is blue",
          },
          id: "2",
          kind: "fillBlank",
        }),
        makeStep({
          content: {
            pairs: [
              { left: "A", right: "1" },
              { left: "B", right: "2" },
            ],
            question: "Match the pairs",
          },
          id: "3",
          kind: "matchColumns",
        }),
      ],
    });

    expect(anyOrder(result[0]?.fillBlankOptions)).toStrictEqual(
      anyOrder([wordOption("sky"), wordOption("ground")]),
    );

    expect(result[1]?.matchColumnsRightItems).toStrictEqual(["2", "1"]);
  });

  it("orders each step's choices the same on every build, without drawing random tiles", () => {
    const sentence = makeSentence({
      distractors: ["Abend", "Fenster", "Tag", "Hund", "Katze", "Haus"],
      id: "30",
    });

    const steps = [
      makeStep({
        content: {
          context: "A greeting",
          options: ["Hallo", "Tschüss", "Danke", "Bitte"].map((text, index) => ({
            feedback: `${text} feedback`,
            id: text,
            isCorrect: index === 0,
            text,
          })),
          question: "How do you say hello?",
        },
        id: "5",
        kind: "multipleChoice",
      }),
      makeStep({
        content: {
          pairs: ["1", "2", "3", "4"].map((right, index) => ({ left: `L${index}`, right })),
          question: "Match the pairs",
        },
        id: "6",
        kind: "matchColumns",
      }),
      makeStep({ content: {}, id: "7", kind: "reading", sentence }),
    ];

    using random = vi.spyOn(Math, "random").mockReturnValue(0);
    const first = serialize({ steps });
    random.mockReturnValue(0.99);

    expect(serialize({ steps })).toStrictEqual(first);
    expect(random).not.toHaveBeenCalled();
  });

  it("marks a sentence whose translation is the sentence itself", () => {
    const result = serialize({
      steps: [
        makeStep({
          content: {},
          id: "13",
          kind: "listening",
          sentence: makeSentence({
            sentence: "How much is the rent?",
            translation: "how much is the rent",
          }),
        }),
        makeStep({
          content: {},
          id: "14",
          kind: "listening",
          sentence: makeSentence({
            sentence: "Guten Morgen, Lara.",
            translation: "Bom dia, Lara.",
          }),
        }),
      ],
    });

    expect(result.map((step) => step.sentence?.readsItself)).toStrictEqual([true, false]);
  });

  it("serializes other orders using the segmenter of each screen, and none for a reply, whose cue may rule them out", () => {
    const sentence = makeSentence({
      otherSentenceOrders: ["The bus arrived yesterday."],
      otherTranslationOrders: ["昨日は紅茶を飲みました。"],
      sentence: "Yesterday the bus arrived.",
      translation: "紅茶を昨日は飲みました。",
    });

    const [step, reply] = serialize({
      steps: [
        makeStep({ content: {}, kind: "reading", sentence }),
        makeStep({
          content: {
            cue: "昨日のことを言いましょう。",
            partner: "友だち",
            thread: [{ speaker: "them", text: "Did the bus come?" }],
          },
          kind: "reply",
          sentence,
        }),
      ],
    });

    expect(reply?.sentence?.otherSentenceOrders).toStrictEqual([]);

    expect(step?.sentence?.otherSentenceOrders).toStrictEqual([
      ["The", "bus", "arrived", "yesterday."],
    ]);

    expect(step?.sentence?.otherTranslationOrders).toStrictEqual([
      ["昨日は", "紅茶を", "飲みました。"],
    ]);
  });

  it("builds translation options from stored distractors and hydrated metadata", () => {
    const result = serializeTranslation(
      makeLessonWord({
        distractors: ["boa tarde", "bom dia", "até logo"],
        id: "10",
        pronunciation: "boa noite",
        translation: "good evening",
        word: "boa noite",
      }),
      [
        makeDistractorWord({ audioUrl: "/audio/boa-tarde.mp3", id: "101", word: "boa tarde" }),
        makeDistractorWord({ audioUrl: "/audio/bom-dia.mp3", id: "102", word: "bom dia" }),
      ],
    );

    expect(anyOrder(result[0]?.translationOptions)).toStrictEqual(
      anyOrder([
        translationOption({ id: "10", word: "boa noite" }),
        translationOption({ audioUrl: "/audio/boa-tarde.mp3", id: "101", word: "boa tarde" }),
        translationOption({ audioUrl: "/audio/bom-dia.mp3", id: "102", word: "bom dia" }),
        translationOption({ id: "distractor:até logo", word: "até logo" }),
      ]),
    );
  });

  it("adds the visible translation prompt punctuation to every translation option", () => {
    const result = serializeTranslation(
      makeLessonWord({
        distractors: ["Boa tarde", "Boa noite."],
        translation: "Good morning!",
        word: "Bom dia",
      }),
    );

    expect(result[0]?.translationOptions.map((option) => option.word)).toStrictEqual([
      "Bom dia!",
      "Boa tarde!",
      "Boa noite!",
    ]);
  });
});

describe(withTileWords, () => {
  it.each([
    {
      language: "it",
      sentence: "Quando pioveva, l'autobus è arrivato.",
      tiles: ["quando", "pioveva", "l'autobus", "è", "arrivato"],
      translation: "Chovia quando o ônibus chegou.",
    },
    {
      language: "en",
      sentence: "Save 10% on $15!",
      tiles: ["save", "10%", "on", "$15"],
      translation: "Economize 10% em $15!",
    },
    {
      language: "en",
      sentence: "I see Anna!",
      tiles: ["I", "see", "Anna"],
      translation: "Vejo Anna!",
    },
    {
      language: "de",
      sentence: "Kinder mögen Äpfel.",
      tiles: ["Kinder", "mögen", "Äpfel"],
      translation: "Crianças gostam de maçãs.",
    },
    {
      language: "en",
      sentence: "Anna likes apples.",
      tiles: ["Anna", "likes", "apples"],
      translation: "Anna gosta de maçãs.",
    },
    {
      language: "en",
      learnerLanguage: "ja",
      sentence: "Tokyo is big.",
      tiles: ["Tokyo", "is", "big"],
      translation: "東京は大きい。",
    },
    {
      language: "en",
      sentence: "John is tall.",
      tiles: ["John", "is", "tall"],
      translation: "João é alto.",
      vocabulary: "my friend John",
    },
    {
      language: "en",
      learnerLanguage: "ko",
      sentence: "Read the book.",
      tiles: ["read", "the", "book"],
      translation: "책을 읽어요.",
      vocabulary: "read",
    },
    {
      language: "en",
      otherOrders: ["the fitting room? Where is"],
      sentence: "Where is the fitting room?",
      tiles: ["where", "is", "the", "fitting", "room"],
      translation: "Onde fica o provador?",
    },
    {
      language: "en",
      otherOrders: ["Today, London is busy."],
      sentence: "London is busy today.",
      tiles: ["London", "is", "busy", "today"],
      translation: "Londres está movimentada hoje.",
    },
  ])(
    "removes sentence cues without changing the answer to $sentence",
    ({
      language,
      learnerLanguage = "pt",
      otherOrders = [],
      sentence,
      translation,
      tiles,
      vocabulary,
    }) => {
      const [exercise] = serialize({
        lessonWords: vocabulary ? [makeLessonWord({ word: vocabulary })] : [],
        steps: [
          makeStep({
            content: {},
            kind: "reading",
            sentence: makeSentence({ otherSentenceOrders: otherOrders, sentence, translation }),
          }),
        ],
      });

      if (!exercise) {
        throw new Error("Missing reading");
      }

      const shown = withTileWords({
        exercise,
        lesson: { language: learnerLanguage, targetLanguage: language },
      });

      expect(
        shown.wordBankOptions.map((tile) => tile.tileWord ?? tile.word).toSorted(),
      ).toStrictEqual(tiles.toSorted());

      expect(shown.wordBankOptions.map((tile) => tile.word).toSorted()).toStrictEqual(
        sentence.split(" ").toSorted(),
      );
    },
  );
});
