import { describe, expect, it } from "vitest";
import { owesReturn, tallyLessonRun } from "./lesson-run";
import { type PlayableLibraryStep } from "./playable-lesson";

function step(id: string, kind: PlayableLibraryStep["kind"]) {
  return { id, kind };
}

const lesson = [
  step("hook", "hook"),
  step("idea", "explanation"),
  step("check-1", "check"),
  step("typed", "typedAnswer"),
  step("check-2", "check"),
  step("summary", "summary"),
];

describe(tallyLessonRun, () => {
  it("is complete once every answerable screen has an answer, counting first answers only", () => {
    const tally = tallyLessonRun({
      attempts: [
        { isCorrect: false, stepId: "check-1" },
        { isCorrect: true, stepId: "typed" },
        { isCorrect: true, stepId: "check-2" },
        { isCorrect: true, stepId: "check-1" },
        { isCorrect: true, stepId: "check-1" },
      ],
      steps: lesson,
    });

    expect(tally).toStrictEqual({
      correctCount: 2,
      incorrectCount: 1,
      isComplete: true,
      mistakesFixed: 1,
    });
  });

  it("counts each question a drawn board asks, by its first answer", () => {
    const tally = tallyLessonRun({
      attempts: [
        { isCorrect: false, score: 0.75, stepId: "board" },
        { isCorrect: false, score: 0.75, stepId: "check-1" },
      ],
      steps: [{ asked: 4, id: "board", kind: "activity" }, step("check-1", "check")],
    });

    expect(tally).toMatchObject({ correctCount: 3, incorrectCount: 2, isComplete: true });
  });

  it("isn't complete while a screen is unanswered", () => {
    const tally = tallyLessonRun({
      attempts: [
        { isCorrect: true, stepId: "check-1" },
        { isCorrect: false, stepId: "check-2" },
      ],
      steps: lesson,
    });

    expect(tally.isComplete).toBe(false);
  });

  it('is complete when "I know this" got every check right, skipping the rest', () => {
    const tally = tallyLessonRun({
      attempts: [
        { isCorrect: true, stepId: "check-1" },
        { isCorrect: true, stepId: "check-2" },
      ],
      steps: lesson,
    });

    expect(tally).toStrictEqual({
      correctCount: 2,
      incorrectCount: 0,
      isComplete: true,
      mistakesFixed: 0,
    });
  });

  it("ignores answers to screens outside the lesson and answers without a screen", () => {
    const tally = tallyLessonRun({
      attempts: [
        { isCorrect: true, stepId: "elsewhere" },
        { isCorrect: true, stepId: null },
        { isCorrect: true, stepId: "hook" },
      ],
      steps: lesson,
    });

    expect(tally).toStrictEqual({
      correctCount: 0,
      incorrectCount: 0,
      isComplete: false,
      mistakesFixed: 0,
    });
  });

  it("never waits on an optional screen, and counts it when it's answered", () => {
    const skipped = tallyLessonRun({
      attempts: [
        { isCorrect: true, stepId: "check-1" },
        { isCorrect: true, stepId: "typed" },
      ],
      optionalStepIds: new Set(["check-2"]),
      steps: lesson,
    });

    const answered = tallyLessonRun({
      attempts: [
        { isCorrect: true, stepId: "check-1" },
        { isCorrect: true, stepId: "typed" },
        { isCorrect: false, stepId: "check-2" },
      ],
      optionalStepIds: new Set(["check-2"]),
      steps: lesson,
    });

    expect(skipped).toStrictEqual({
      correctCount: 2,
      incorrectCount: 0,
      isComplete: true,
      mistakesFixed: 0,
    });

    expect(answered).toStrictEqual({
      correctCount: 2,
      incorrectCount: 1,
      isComplete: true,
      mistakesFixed: 0,
    });
  });

  it("completes a lesson with nothing to answer", () => {
    const tally = tallyLessonRun({
      attempts: [],
      steps: [step("idea", "explanation"), step("summary", "summary")],
    });

    expect(tally).toStrictEqual({
      correctCount: 0,
      incorrectCount: 0,
      isComplete: true,
      mistakesFixed: 0,
    });
  });
});

describe(owesReturn, () => {
  const take = { answerKind: null, isCorrect: false };
  const tiles = { answerKind: "reading", fromMemory: false };

  it.each([
    ["a line said from memory", "spokenAnswer", [{ ...take, fromMemory: true }], true],
    ["a line said while reading it", "spokenAnswer", [{ ...take, fromMemory: false }], false],
    [
      "tiles put right in place",
      "reading",
      [
        { ...tiles, isCorrect: false },
        { ...tiles, isCorrect: true },
      ],
      true,
    ],
    [
      "tiles asked again since",
      "reading",
      [
        { ...tiles, isCorrect: false },
        { ...tiles, isCorrect: true },
        { ...tiles, isCorrect: false },
      ],
      false,
    ],
    ["a line right at once", "reading", [{ ...tiles, isCorrect: true }], false],
  ] as const)("decides whether a language lesson asks %s again", (_, kind, tries, expected) => {
    expect(owesReturn({ kind, targetLanguage: "de", tries })).toBe(expected);
  });

  it("asks a written answer again only in a language lesson", () => {
    const tries = [{ answerKind: "typedAnswer", fromMemory: false, isCorrect: false }];

    expect(owesReturn({ kind: "typedAnswer", targetLanguage: "de", tries })).toBe(true);
    expect(owesReturn({ kind: "typedAnswer", targetLanguage: null, tries })).toBe(false);
  });
});
