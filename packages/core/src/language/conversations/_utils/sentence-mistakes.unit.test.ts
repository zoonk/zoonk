import { describe, expect, it } from "vitest";
import { listSentenceMistakes } from "./sentence-mistakes";

const character = (text: string) => ({ speaker: "character" as const, text });
const learner = (text: string) => ({ speaker: "learner" as const, text });

const correction = (said: string, better: string) => ({
  occurrences: [{ better, said }],
  why: `${said}: ${better}`,
});

function listMistakes(
  turns: Parameters<typeof listSentenceMistakes>[0]["turns"],
  corrections: ReturnType<typeof correction>[],
) {
  return listSentenceMistakes({
    corrections,
    language: "en",
    openingLine: "Hi, it's Emma!",
    pronunciation: [],
    turns,
  });
}

describe(listSentenceMistakes, () => {
  it("asks a sentence again with one mistake left in each wrong reply", () => {
    const [mistake] = listMistakes(
      [
        character("What do you do for work?"),
        learner("I'm a nurse. I have 30 years and I work there since two years."),
      ],
      [
        correction("I have 30 years", "I'm 30 years old"),
        correction("I work there since", "I've worked there for"),
      ],
    );

    expect(mistake).toMatchObject({
      answer: "I have 30 years and I work there since two years.",
      correctAnswer: "I'm 30 years old and I've worked there for two years.",
      question: "What do you do for work?",
    });

    expect(mistake?.options.map(({ isCorrect, text }) => ({ isCorrect, text }))).toStrictEqual([
      { isCorrect: true, text: "I'm 30 years old and I've worked there for two years." },
      { isCorrect: false, text: "I have 30 years and I've worked there for two years." },
      { isCorrect: false, text: "I'm 30 years old and I work there since two years." },
    ]);
  });

  it("never offers a right reply that may still be wrong", () => {
    const mistakes = listMistakes(
      [
        character("Where do you live now?"),
        learner("I live in São Paulo. I arrive in Monday and she have a car."),
        character("Does she like it there?"),
        learner("She like it."),
      ],
      [correction("in", "on"), correction("she have", "she has"), correction("like", "likes")],
    );

    expect(mistakes.map(({ correctAnswer }) => correctAnswer)).toStrictEqual(["She likes it."]);
  });
});
