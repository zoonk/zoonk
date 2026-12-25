import { describe, expect, it } from "vitest";
import { tallyLessonRun } from "./lesson-run";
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
      shown: { correct: 2, total: 3 },
    });
  });

  it("leaves a practice played in turns out of the count the lesson's end shows", () => {
    const tally = tallyLessonRun({
      attempts: [
        { isCorrect: true, stepId: "check-1" },
        { inTurns: true, isCorrect: false, stepId: "practice" },
      ],
      steps: [step("check-1", "check"), step("practice", "activity")],
    });

    expect(tally).toMatchObject({
      correctCount: 1,
      incorrectCount: 1,
      isComplete: true,
      shown: { correct: 1, total: 1 },
    });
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
      shown: { correct: 2, total: 2 },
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
      shown: { correct: 0, total: 0 },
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
      shown: { correct: 2, total: 2 },
    });

    expect(answered).toStrictEqual({
      correctCount: 2,
      incorrectCount: 1,
      isComplete: true,
      mistakesFixed: 0,
      shown: { correct: 2, total: 3 },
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
      shown: { correct: 0, total: 0 },
    });
  });
});
