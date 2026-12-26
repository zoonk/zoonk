import { describe, expect, it } from "vitest";
import { applyClassChange } from "./apply-class-change";
import { type ClassChange } from "./change-school-class";
import { type SchoolClass } from "./school-class-schema";

type Step = SchoolClass["steps"][number];

function step(kind: Step["kind"], minutes: number): Step {
  return {
    board: `Board of ${kind}`,
    do: `Do ${kind}.`,
    kind,
    minutes,
    say: null,
    title: `The ${kind}`,
    watch: "Hands go up.",
  };
}

const GIVEN: SchoolClass = {
  activity: {
    answer: "They match.",
    groupSize: 2,
    groups: "One folds, the other marks.",
    prepare: null,
    question: "What matches?",
    safety: null,
    steps: ["Fold the strip."],
    title: "Fold and compare",
    trouble: "The strip tears.",
  },
  ahead: "Try eighths.",
  behind: "Fold the first one for them.",
  bring: [
    { thing: "Chalk", who: "class" },
    { thing: "1 paper strip", who: "pair" },
  ],
  goal: "Say which of two folds is bigger.",
  mistakes: [],
  rooms: {
    projector: [{ change: "Show the strip.", step: 2 }],
    tablets: [{ change: "Do the lesson.", step: 3 }],
  },
  steps: [step("start", 5), step("activity", 25), step("practice", 12), step("check", 8)],
  title: "Same size",
};

const SAME: ClassChange = {
  activity: null,
  ahead: null,
  behind: null,
  bring: null,
  fits: true,
  goal: null,
  hasCheck: true,
  hasWorksheet: true,
  mistakes: null,
  steps: GIVEN.steps.map(({ minutes }, index) => ({ minutes, was: index + 1, words: null })),
};

describe(applyClassChange, () => {
  it("keeps every word nobody asked to change, and moves what a room adds with its step", () => {
    const applied = applyClassChange({
      change: {
        ...SAME,
        bring: [{ thing: "Chalk", who: "class" }],
        hasWorksheet: false,
        steps: [
          { minutes: 5, was: 1, words: null },
          { minutes: 8, was: 4, words: null },
          { minutes: 22, was: 2, words: null },
        ],
      },
      given: GIVEN,
    });

    const [start, activity, , check] = GIVEN.steps;

    expect(applied).toStrictEqual({
      hasCheck: true,
      hasWorksheet: false,
      minutes: 35,
      plan: {
        ...GIVEN,
        bring: [{ thing: "Chalk", who: "class" }],
        rooms: { projector: [{ change: "Show the strip.", step: 3 }], tablets: [] },
        steps: [start, check, { ...activity, minutes: 22 }],
      },
    });
  });

  it.each([
    ["something that isn't about the class", { ...SAME, fits: false }],
    ["a class with no steps", { ...SAME, steps: [] }],
    ["a step that was never there", { ...SAME, steps: [{ minutes: 50, was: 9, words: null }] }],
    [
      "the same step twice",
      {
        ...SAME,
        steps: [
          { minutes: 25, was: 1, words: null },
          { minutes: 25, was: 1, words: null },
        ],
      },
    ],
  ])("changes nothing for %s", (_name, change) => {
    expect(applyClassChange({ change, given: GIVEN })).toBeNull();
  });
});
