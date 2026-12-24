import { describe, expect, it } from "vitest";
import { listSentenceMistakes } from "./sentence-mistakes";

const character = (text: string) => ({ speaker: "character" as const, text });
const learner = (text: string) => ({ speaker: "learner" as const, text });

const correction = (line: number | null, said: string, better: string) => ({
  occurrences: [{ better, line, said }],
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

const rightReplies = (...input: Parameters<typeof listMistakes>) =>
  listMistakes(...input).map(({ correctAnswer, question }) => ({ correctAnswer, question }));

describe(listSentenceMistakes, () => {
  it("asks a sentence again with one mistake left in each wrong reply", () => {
    const [mistake] = listMistakes(
      [
        character("What do you do for work?"),
        learner("I'm a nurse. I have 30 years and I work there since two years."),
      ],
      [
        correction(2, "I have 30 years", "I'm 30 years old"),
        correction(2, "I work there since", "I've worked there for"),
      ],
    );

    expect(mistake).toMatchObject({
      answer: "I have 30 years and I work there since two years.",
      context: "What do you do for work?",
      correctAnswer: "I'm 30 years old and I've worked there for two years.",
      question: "I'm a nurse. ______",
    });

    expect(mistake?.options).toStrictEqual([
      {
        isCorrect: true,
        reason: "",
        text: "I'm 30 years old and I've worked there for two years.",
      },
      {
        isCorrect: false,
        reason: "I have 30 years: I'm 30 years old",
        text: "I have 30 years and I've worked there for two years.",
      },
      {
        isCorrect: false,
        reason: "I work there since: I've worked there for",
        text: "I'm 30 years old and I work there since two years.",
      },
    ]);
  });

  it("corrects the words on the line the review names, whatever case they're said in elsewhere", () => {
    const turns = [
      character("Where do you live?"),
      learner("In Boston."),
      character("When do you leave?"),
      learner("I leave in Monday."),
    ];

    expect(rightReplies(turns, [correction(4, "in", "on")])).toStrictEqual([
      { correctAnswer: "I leave on Monday.", question: "When do you leave?" },
    ]);

    expect(rightReplies(turns, [correction(null, "in", "on")])).toStrictEqual([]);
  });

  it("writes a correction's own question marks once", () => {
    const turns = [character("Soy la doctora Ruiz."), learner("¿Tú es médico?")];

    expect(
      rightReplies(turns, [correction(2, "¿Tú es médico?", "¿Tú eres médico?")]),
    ).toStrictEqual([{ correctAnswer: "¿Tú eres médico?", question: "Soy la doctora Ruiz." }]);
  });

  it("leaves out a sentence whose corrections clash", () => {
    const turns = [character("Does she eat fruit?"), learner("She don't likes apples.")];

    const clash = [
      correction(2, "She don't", "She doesn't"),
      correction(2, "don't likes", "doesn't like"),
    ];

    expect(rightReplies(turns, clash)).toStrictEqual([]);
  });

  it("asks what the learner was answering, past a listening sound and with a short question's line before it", () => {
    const turns = [
      character("What do you do every day?"),
      learner("My sister"),
      character("Mm."),
      learner("study with me."),
      character("And yesterday?"),
      learner("I go to school."),
    ];

    expect(
      rightReplies(turns, [correction(4, "study", "studies"), correction(6, "I go", "I went")]),
    ).toStrictEqual([
      { correctAnswer: "My sister studies with me.", question: "What do you do every day?" },
      { correctAnswer: "I went to school.", question: "What do you do every day? And yesterday?" },
    ]);
  });
});
