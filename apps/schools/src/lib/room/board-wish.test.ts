import { describe, expect, it } from "vitest";
import { type QuestionWish, getNextStep } from "./board-wish";

const wish: QuestionWish = {
  answer: null,
  answered: 3,
  at: 0,
  isOver: false,
  isSaved: true,
  isTest: false,
  length: 5,
  of: 26,
  questionId: "a",
  race: null,
  sealed: "sealed",
};

const answer = { bars: [1, 2], right: 1 };

describe("what the class's board is told next", () => {
  it("clears what the last lesson left, once", () => {
    expect(getNextStep("unknown", null)).toStrictEqual({ kind: "nothing" });
    expect(getNextStep(null, null)).toBeNull();
  });

  it("puts the question up before its answer, however late the line is", () => {
    const shown = { ...wish, answer };

    expect(getNextStep("unknown", shown)).toMatchObject({ kind: "question", questionId: "a" });
    expect(getNextStep(wish, shown)).toStrictEqual({ answer, kind: "answer", race: null });
    expect(getNextStep(shown, { ...shown, questionId: "b" })).toMatchObject({ kind: "question" });
  });

  it("says only what changed, and takes the questions down at the end", () => {
    expect(getNextStep(wish, wish)).toBeNull();
    expect(getNextStep(wish, { ...wish, answered: 4 })).toStrictEqual({ kind: "count" });

    expect(getNextStep(wish, { ...wish, isOver: true, isTest: true })).toStrictEqual({
      kind: "nothing",
    });
  });

  it("moves the tables of a race as their hands are counted, after the answer is up", () => {
    const shown = { ...wish, answer: { bars: null, right: 1 }, race: { teams: [0, 0] } };
    const moved = { ...shown, answered: 8, race: { teams: [0.125, 0] } };

    expect(getNextStep(shown, moved)).toStrictEqual({
      answer: shown.answer,
      kind: "answer",
      race: moved.race,
    });

    expect(getNextStep(moved, moved)).toBeNull();
    expect(getNextStep(shown, { ...shown, answered: 8 })).toStrictEqual({ kind: "count" });
  });

  it("ends a round again once its last answer is saved, so the class's goal has it", () => {
    const over = { ...wish, isOver: true, isSaved: false };

    expect(getNextStep(wish, over)).toStrictEqual({ isSaved: false, kind: "finish", race: null });

    expect(getNextStep(over, { ...over, isSaved: true })).toStrictEqual({
      isSaved: true,
      kind: "finish",
      race: null,
    });

    expect(getNextStep(over, over)).toBeNull();
  });

  it("says a screen again when it's asked to, and shows what happens on it a beat at a time", () => {
    const screen = { at: 2, beat: 0, lessonId: "lesson", said: 0, version: 1 };
    const shown = { at: 2, beat: 0, kind: "screen", lessonId: "lesson", version: 1 };
    const played = { ...screen, beat: 1 };

    expect(getNextStep(screen, screen)).toBeNull();
    expect(getNextStep(screen, { ...screen, said: 1 })).toStrictEqual(shown);
    expect(getNextStep(screen, played)).toStrictEqual({ ...shown, beat: 1 });
    expect(getNextStep(null, played)).toStrictEqual({ ...shown, beat: 1 });
    expect(getNextStep(played, screen)).toStrictEqual(shown);
  });
});
