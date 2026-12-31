import { describe, expect, it } from "vitest";
import { reviewCards } from "./review-cards";

const start = {
  due: [{ id: "one", text: "hola", wordId: "hello" }],
  finished: new Set(["greet"]),
  language: "es",
  opener: true,
  sentences: [
    { lessonId: "later", sentence: { sentence: "Hola, Ana" }, translation: "Hello, Ana" },
    { lessonId: "greet", sentence: { sentence: "Hola, Diego" }, translation: "Hello, Diego" },
    { lessonId: "greet", sentence: { sentence: "Adiós, Diego" }, translation: "Bye, Diego" },
  ],
  taught: [
    { lessonId: "greet", translation: "Hello", wordId: "hello" },
    { lessonId: "greet", translation: "Bye", wordId: "bye" },
  ],
};

describe("a line at the start of the next lesson", () => {
  it("brings back a word inside a sentence the student knows and keeps future lines out", () => {
    expect(reviewCards(start)).toStrictEqual([
      {
        choices: ["Adiós, Diego", "Hola, Diego"],
        id: "one",
        meaning: "Hola, Diego",
        text: "Hello, Diego",
      },
    ]);
  });

  it("keeps the word when the only other sentence is from a future lesson", () => {
    expect(reviewCards({ ...start, sentences: start.sentences.slice(0, 2) })).toStrictEqual([
      { choices: ["Bye", "Hello"], id: "one", meaning: "Hello", text: "hola" },
    ]);
  });

  it("never asks a word on another course's schedule before this course teaches it", () => {
    expect(reviewCards({ ...start, finished: new Set(["later"]) })).toStrictEqual([]);
  });
});
