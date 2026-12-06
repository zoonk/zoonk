import { describe, expect, it } from "vitest";
import { buildReadingPromptWords } from "./reading-prompt-words";

const pt = { languages: { language: "pt", targetLanguage: "en" } };

function vocabulary(words: [word: string, translation: string][]) {
  return words.map(([word, translation]) => ({ translation, word }));
}

describe(buildReadingPromptWords, () => {
  it("shows each prompt word the sentence word whose translation it is", () => {
    expect(
      buildReadingPromptWords({
        ...pt,
        prompt: "Eu gosto de café.",
        sentence: "I like coffee.",
        vocabulary: vocabulary([
          ["I", "eu"],
          ["like", "gosto"],
        ]),
      }),
    ).toStrictEqual([
      { translation: "I", word: "Eu" },
      { translation: "like", word: "gosto" },
      { translation: null, word: "de" },
      { translation: null, word: "café." },
    ]);
  });

  it("matches without punctuation or case and shows the word as the sentence writes it", () => {
    expect(
      buildReadingPromptWords({
        ...pt,
        prompt: "Olá!",
        sentence: "Hello!",
        vocabulary: vocabulary([["hello", "olá"]]),
      }),
    ).toStrictEqual([{ translation: "Hello", word: "Olá!" }]);
  });

  it("gives a repeated word each matching sentence word once", () => {
    expect(
      buildReadingPromptWords({
        ...pt,
        prompt: "o gato e o cão e o",
        sentence: "The cat and the dog",
        vocabulary: vocabulary([
          ["the", "o"],
          ["cat", "gato"],
          ["and", "e"],
          ["dog", "cão"],
        ]),
      }),
    ).toStrictEqual([
      { translation: "The", word: "o" },
      { translation: "cat", word: "gato" },
      { translation: "and", word: "e" },
      { translation: "the", word: "o" },
      { translation: "dog", word: "cão" },
      { translation: null, word: "e" },
      { translation: null, word: "o" },
    ]);
  });

  it("shows nothing on a word two different sentence words translate", () => {
    expect(
      buildReadingPromptWords({
        ...pt,
        prompt: "um carro e um ônibus",
        sentence: "a car and one bus",
        vocabulary: vocabulary([
          ["a", "um"],
          ["car", "carro"],
          ["and", "e"],
          ["one", "um"],
          ["bus", "ônibus"],
        ]),
      }),
    ).toStrictEqual([
      { translation: null, word: "um" },
      { translation: "car", word: "carro" },
      { translation: "and", word: "e" },
      { translation: null, word: "um" },
      { translation: "bus", word: "ônibus" },
    ]);
  });

  it("shows a sentence word on the phrase that translates it", () => {
    expect(
      buildReadingPromptWords({
        ...pt,
        prompt: "Meu cartão de embarque indica o portão B12",
        sentence: "My boarding pass says gate B12",
        vocabulary: vocabulary([["gate", "o portão"]]),
      }),
    ).toStrictEqual([
      { translation: null, word: "Meu" },
      { translation: null, word: "cartão" },
      { translation: null, word: "de" },
      { translation: null, word: "embarque" },
      { translation: null, word: "indica" },
      { translation: "gate", word: "o portão" },
      { translation: null, word: "B12" },
    ]);
  });

  it("shows the phrase, not the word inside it, where both start", () => {
    expect(
      buildReadingPromptWords({
        ...pt,
        prompt: "Onde fica o portão?",
        sentence: "Where is the gate?",
        vocabulary: vocabulary([
          ["the", "o"],
          ["gate", "o portão"],
        ]),
      }),
    ).toStrictEqual([
      { translation: null, word: "Onde" },
      { translation: null, word: "fica" },
      { translation: "gate", word: "o portão?" },
    ]);

    expect(
      buildReadingPromptWords({
        ...pt,
        prompt: "Meu andar fica no andar de cima",
        sentence: "My floor is upstairs",
        vocabulary: vocabulary([
          ["floor", "andar"],
          ["upstairs", "no andar de cima"],
        ]),
      }),
    ).toStrictEqual([
      { translation: null, word: "Meu" },
      { translation: "floor", word: "andar" },
      { translation: null, word: "fica" },
      { translation: "upstairs", word: "no andar de cima" },
    ]);
  });

  it.each([
    {
      expected: [
        { translation: null, word: "Quanto" },
        { translation: null, word: "eu" },
        { translation: null, word: "pago" },
        { translation: "upfront", word: "antecipadamente?" },
      ],
      prompt: "Quanto eu pago antecipadamente?",
      sentence: "How much do I pay upfront?",
      words: [
        ["pay", "pagar"],
        ["upfront", "antecipadamente"],
      ],
    },
  ] satisfies {
    expected: { translation: string | null; word: string }[];
    prompt: string;
    sentence: string;
    words: [string, string][];
  }[])(
    "shows nothing on a word no sentence word translates: $prompt",
    ({ expected, prompt, sentence, words }) => {
      expect(
        buildReadingPromptWords({ ...pt, prompt, sentence, vocabulary: vocabulary(words) }),
      ).toStrictEqual(expected);
    },
  );

  it("splits a prompt without spaces at the words a dictionary finds", () => {
    expect(
      buildReadingPromptWords({
        ...pt,
        prompt: "新幹線に乗ります。",
        sentence: "I take the train.",
        vocabulary: vocabulary([
          ["take", "乗る"],
          ["train", "新幹線"],
        ]),
      }),
    ).toStrictEqual([
      { translation: "train", word: "新幹線" },
      { translation: null, word: "に" },
      { translation: null, word: "乗ります。" },
    ]);

    expect(
      buildReadingPromptWords({
        ...pt,
        prompt: "ฉันชอบกาแฟ",
        sentence: "I like coffee",
        vocabulary: vocabulary([
          ["I", "ฉัน"],
          ["like", "ชอบ"],
          ["coffee", "กาแฟ"],
        ]),
      }),
    ).toStrictEqual([
      { translation: "I", word: "ฉัน" },
      { translation: "like", word: "ชอบ" },
      { translation: "coffee", word: "กาแฟ" },
    ]);
  });
});
