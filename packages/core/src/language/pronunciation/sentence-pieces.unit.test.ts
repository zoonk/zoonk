import { describe, expect, it } from "vitest";
import { matchSpokenAnswer } from "../../library/language/spoken-answer-match";
import { gradeSentencePieces, saidOnlyTheWord, toSentencePieces } from "./sentence-pieces";

describe(toSentencePieces, () => {
  it("marks the word in place, leaving its punctuation outside the mark", () => {
    expect(
      toSentencePieces({ language: "it", sentence: "È la mia, non la tua.", word: "mia" }),
    ).toStrictEqual([
      { focus: false, text: "È la " },
      { focus: true, text: "mia" },
      { focus: false, text: ", non la tua." },
    ]);
  });

  it("marks every occurrence, whatever its case", () => {
    expect(
      toSentencePieces({ language: "it", sentence: "Mia sorella è amica mia.", word: "mia" }),
    ).toStrictEqual([
      { focus: true, text: "Mia" },
      { focus: false, text: " sorella è amica " },
      { focus: true, text: "mia" },
      { focus: false, text: "." },
    ]);
  });

  it("finds a Cyrillic review word in a legacy Latin sentence", () => {
    expect(
      toSentencePieces({ language: "sr", sentence: "Ljubav je lepa.", word: "љубав" }),
    ).toStrictEqual([
      { focus: true, text: "Ljubav" },
      { focus: false, text: " je lepa." },
    ]);
  });

  it("keeps an unspaced sentence whole, as grading treats it as one word", () => {
    expect(
      toSentencePieces({ language: "zh", sentence: "我喜欢猫。", word: "我喜欢猫" }),
    ).toStrictEqual([
      { focus: true, text: "我喜欢猫" },
      { focus: false, text: "。" },
    ]);

    expect(
      toSentencePieces({
        language: "ja",
        sentence: "私は猫が好きです。",
        word: "私は猫が好きです",
      }),
    ).toStrictEqual([
      { focus: true, text: "私は猫が好きです" },
      { focus: false, text: "。" },
    ]);
  });

  it("has nothing to say for a sentence without the word, or with only the word", () => {
    expect(toSentencePieces({ language: "it", sentence: "La tua casa.", word: "mia" })).toBeNull();
    expect(toSentencePieces({ language: "it", sentence: "Mia!", word: "mia" })).toBeNull();
    expect(toSentencePieces({ language: "it", sentence: "Mia·amica.", word: "mia" })).toBeNull();
    expect(toSentencePieces({ language: "en", sentence: "Can't!", word: "can't" })).toBeNull();
    expect(toSentencePieces({ language: "ja", sentence: "猫。", word: "猫" })).toBeNull();
  });
});

describe(gradeSentencePieces, () => {
  const sentence = "Mia sorella è amica mia.";
  const pieces = toSentencePieces({ language: "it", sentence, word: "mia" }) ?? [];

  it("is right only when every occurrence of the word is", () => {
    const { words } = matchSpokenAnswer({
      expected: sentence,
      heard: "Mia sorella e amica Livia",
      language: "it",
    });

    expect(gradeSentencePieces({ language: "it", pieces, word: "mia", words })).toStrictEqual({
      isCorrect: false,
      pieces: [
        { heard: null, status: "correct", text: "Mia" },
        { heard: null, status: null, text: " sorella è amica " },
        { heard: "livia", status: "different", text: "mia" },
        { heard: null, status: null, text: "." },
      ],
      score: 0.5,
    });
  });

  it("ignores the rest of the sentence", () => {
    const { words } = matchSpokenAnswer({
      expected: sentence,
      heard: "Mia sorela amica mia",
      language: "it",
    });

    expect(gradeSentencePieces({ language: "it", pieces, word: "mia", words })).toMatchObject({
      isCorrect: true,
      score: 1,
    });
  });
});

function said(transcript: string) {
  return saidOnlyTheWord({ language: "it", sentence: "È la mia casa.", transcript, word: "mia" });
}

describe(saidOnlyTheWord, () => {
  it("tells a lone word from a sentence said with slips", () => {
    expect(said("mia")).toBe(true);
    expect(said("è la Livia casa")).toBe(false);
    expect(said("mia casa")).toBe(false);
    expect(said("fixture recording")).toBe(false);
  });

  it("never applies to an unspaced sentence, whose word is the whole sentence", () => {
    expect(
      saidOnlyTheWord({
        language: "zh",
        sentence: "我喜欢猫。",
        transcript: "我",
        word: "我喜欢猫",
      }),
    ).toBe(false);
  });
});
