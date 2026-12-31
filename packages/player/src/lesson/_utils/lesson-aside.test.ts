import { describe, expect, it } from "vitest";
import { contentStep, explanationStep, teachingStep } from "../../preview/preview-steps";
import { stepResult } from "../_test-utils/lesson-steps";
import { type PlayableLibraryStep } from "../lesson-player-types";
import { getLessonOutline, getLessonRecap, splitQuestionData } from "./lesson-aside";

function stateOf(
  steps: PlayableLibraryStep[],
  { checked = false, position = 0, queue = steps.map((step) => step.id) } = {},
) {
  return {
    phase: checked ? ("feedback" as const) : ("playing" as const),
    position,
    queue,
    results: checked ? { [queue[position] ?? ""]: stepResult(false) } : {},
    steps: Object.fromEntries(steps.map((step) => [step.id, step])),
  };
}

describe(splitQuestionData, () => {
  it("shows a question's code above it, with the question as its title", () => {
    const code = "```python\nfor i in range(3):\n    print(i)\n```";

    expect(splitQuestionData(`What does this print?\n${code}`)).toStrictEqual({
      data: code,
      question: "What does this print?",
    });

    expect(splitQuestionData(`Look at this:\n\n${code}\n\nWhat does it print?`)).toStrictEqual({
      data: `Look at this:\n\n${code}`,
      question: "What does it print?",
    });
  });

  it("keeps a question with no table or code whole", () => {
    expect(splitQuestionData("What is `x`?")).toStrictEqual({
      data: null,
      question: "What is `x`?",
    });
  });
});

describe(getLessonOutline, () => {
  const hook = contentStep("hook", {
    content: { text: "Microwaves don't heat food from the inside.", variant: "text" },
  });

  const first = explanationStep({ text: "Water molecules spin.", title: "Molecules that spin" });
  const second = explanationStep({ text: "Spinning makes heat.", title: "From spin to heat" });
  const example = teachingStep("workedExample");
  const check = teachingStep("check");

  it("numbers the titled reading screens and marks the one in view and the ones read", () => {
    const outline = getLessonOutline(
      stateOf([hook, first, second, example, check], { position: 2 }),
    );

    expect(outline.rows).toStrictEqual([
      { id: first.id, number: 1, state: "read", title: "Molecules that spin" },
      { id: second.id, number: 2, state: "current", title: "From spin to heat" },
      { id: example.id, number: 3, state: "ahead", title: "Reading the cloud" },
    ]);

    expect(outline.questions).toBe(1);
  });
});

function recapOf(
  written: PlayableLibraryStep[],
  {
    checked = false,
    played,
    targetLanguage = null,
  }: { checked?: boolean; played: string[]; targetLanguage?: string | null },
) {
  const steps = written.map((step, position) => ({ ...step, position }));
  const state = stateOf(steps, { checked, position: played.length - 1, queue: played });
  return getLessonRecap({ ...state, targetLanguage })?.step.id ?? null;
}

describe(getLessonRecap, () => {
  const hook = contentStep("hook", {
    content: { text: "Microwaves don't heat food from the inside.", variant: "text" },
    id: "hook",
  });

  const first = explanationStep({ text: "Water molecules spin." }, { id: "first" });
  const second = explanationStep({ text: "Spinning makes heat." }, { id: "second" });
  const quiz = teachingStep("check", { id: "quiz" });
  const back = ["hook", "quiz", "first", "second", "quiz"];

  it("recaps a question moved ahead of its explanations with the one it was written after, once read", () => {
    const written = [hook, first, second, quiz];

    expect(recapOf(written, { played: ["hook", "quiz"] })).toBeNull();
    expect(recapOf(written, { checked: true, played: ["hook", "quiz"] })).toBeNull();
    expect(recapOf(written, { played: back })).toBe("second");
  });

  it("recaps a question written before its explanations with the one after it, once checked", () => {
    const written = [hook, quiz, first, second];

    expect(recapOf(written, { checked: true, played: ["hook", "quiz"] })).toBeNull();
    expect(recapOf(written, { played: back })).toBeNull();
    expect(recapOf(written, { checked: true, played: back })).toBe("first");

    const explainedFirst = ["hook", "first", "second", "quiz"];

    expect(recapOf(written, { played: explainedFirst })).toBeNull();
    expect(recapOf(written, { checked: true, played: explainedFirst })).toBe("first");
  });

  it("keeps what a language lesson explained away from its question until it's checked", () => {
    const written = [first, quiz];
    const asked = { played: ["first", "quiz"], targetLanguage: "sr" };

    expect(recapOf(written, asked)).toBeNull();
    expect(recapOf(written, { ...asked, checked: true })).toBe("first");
  });

  it('recaps the screen a question was written after when "Explain first" brought the next one', () => {
    expect(recapOf([first, quiz, second], { played: ["first", "second", "quiz"] })).toBe("first");
  });
});
