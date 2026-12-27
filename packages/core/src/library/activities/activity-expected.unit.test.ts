import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { getActivityRoundedAnswer } from "./activity-answers";
import { getActivityExpected } from "./activity-expected";
import { activityExpectedSchema } from "./activity-expected-answer";
import { activityContentSchema, getActivityTemplate } from "./activity-templates";

const temperature = {
  check: {
    answer: 5,
    explanation: "Three degrees to zero, five more above it.",
    kind: "numeric",
    question: "Where does it land?",
    tolerance: { kind: "absolute", value: 0 },
  },
  fields: {
    outputs: [{ formula: "-3 + rise", id: "noon", label: "At noon" }],
    variables: [{ initial: 0, label: "Rise", max: 10, min: 0, name: "rise", step: 1 }],
  },
  prompt: "Warm it up to noon's temperature.",
  template: "formulaModel",
};

describe(getActivityExpected, () => {
  it("uses the check's answer for numeric checks", () => {
    expect(getActivityExpected(activityContentSchema.parse(temperature))).toStrictEqual({
      kind: "numeric",
      value: 5,
    });
  });

  it.each([
    { answer: 251.54, displayed: 252, tolerance: 0.05 },
    { answer: -25.5, displayed: -26, tolerance: 0.05 },
  ])(
    "keeps $answer exact, with $displayed only as its rounded answer",
    ({ answer, displayed, tolerance }) => {
      const content = activityContentSchema.parse({
        ...temperature,
        check: { ...temperature.check, answer, tolerance: { kind: "absolute", value: tolerance } },
      });

      expect(getActivityExpected(content)).toStrictEqual({ kind: "numeric", value: answer });
      expect(getActivityRoundedAnswer(content)?.value).toBe(displayed);
    },
  );

  it("uses the correct option for choice checks", () => {
    const content = activityContentSchema.parse({
      ...temperature,
      check: {
        kind: "choice",
        options: [
          { id: "a", isCorrect: false, reason: "It crosses zero.", text: "11" },
          { id: "b", isCorrect: true, reason: "Three to zero, then five.", text: "5" },
        ],
        question: "Where does it land?",
      },
    });

    expect(getActivityExpected(content)).toStrictEqual({ kind: "choice", optionId: "b" });
  });

  it("computes the end state for interaction checks from the fields", () => {
    const content = activityContentSchema.parse(activityContentFixtures.categorize);

    expect(getActivityExpected(content)).toMatchObject({
      answer: { kind: "assignment", pairs: { i1: "chemical", i2: "physical", i3: "chemical" } },
      kind: "interaction",
    });
  });

  // Native clients decode the step check's `expected` as closed objects: a key the contract
  // doesn't list fails the whole answer there.
  it("computes every template's end state with only the keys the contract publishes", () => {
    const contents = [
      ...Object.values(activityContentFixtures),
      ...Object.values(engineModeFixtures).flatMap((modes): unknown[] => Object.values(modes)),
    ].map((content) => activityContentSchema.parse(content));

    const ends = contents.flatMap(
      (content) => getActivityTemplate(content.template)?.computeExpected(content.fields) ?? [],
    );

    expect(new Set(ends.map((end) => end.kind)).size).toBeGreaterThan(10);

    for (const answer of ends) {
      const expected = { answer, kind: "interaction" };

      expect(activityExpectedSchema.parse(expected)).toStrictEqual(expected);
    }
  });
});
