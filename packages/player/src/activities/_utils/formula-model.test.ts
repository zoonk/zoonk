import { activityContentSchema } from "@zoonk/core/library/activities/activity-templates";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { samplePractice } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { describe, expect, it } from "vitest";
import { outputCurve, practiceTarget } from "./formula-model";

const variables = [
  { initial: 3, max: 6, min: 2, name: "price" },
  { initial: 10, max: 20, min: 0, name: "cost" },
];

describe(outputCurve, () => {
  it("sweeps one slider with the others held where they are", () => {
    const curve = outputCurve({
      formula: "price * 100 - cost",
      values: { cost: 20, price: 3 },
      variable: variables[0] ?? { initial: 0, max: 1, min: 0, name: "x" },
    });

    expect(curve[0]).toStrictEqual({ x: 2, y: 180 });
    expect(curve.at(-1)).toStrictEqual({ x: 6, y: 580 });
  });
});

function model({
  answer,
  formula,
  max,
  min,
  step,
}: {
  answer: number;
  formula: string;
  max: number;
  min: number;
  step: number;
}) {
  const axis = { initial: min, label: "Resistance", max, min, name: "ohms", step };

  const content = activityContentSchema.parse({
    ...activityContentFixtures.formulaModel,
    check: {
      answer,
      explanation: "The reading reaches the target.",
      inputs: [],
      kind: "numeric",
      output: "y",
      question: "Reach the target.",
      tolerance: { kind: "absolute", value: 0 },
    },
    fields: { outputs: [{ formula, id: "y", label: "Reading" }], variables: [axis] },
    practice: samplePractice,
  });

  return { axis, content };
}

const ohm = model({ answer: 0.5, formula: "6 / ohms", max: 30, min: 6, step: 2 });
const peak = model({ answer: 36, formula: "ohms * (12 - ohms)", max: 10, min: 0, step: 1 });

describe(practiceTarget, () => {
  it.each([
    { at: 22, case: "Ohm's law from 22", expected: { x: 12, y: 0.5 }, ...ohm },
    { at: 24, case: "Ohm's law from 24", expected: { x: 12, y: 0.5 }, ...ohm },
    {
      at: 6,
      case: "a stop the curve passes between samples",
      expected: { x: 2, y: 11 },
      ...model({ answer: 11, formula: "ohms * (7.5 - ohms)", max: 7, min: 0, step: 1 }),
    },
    { at: 5, case: "a peak only a stop reaches", expected: { x: 6, y: 36 }, ...peak },
    {
      at: 6,
      case: "two stops as near, the lower",
      expected: { x: 4, y: 32 },
      ...model({ answer: 32, formula: "ohms * (12 - ohms)", max: 10, min: 0, step: 1 }),
    },
  ])(
    "marks the passing stop nearest the learner on a miss: $case",
    ({ at, axis, content, expected }) => {
      expect(
        practiceTarget({ axis, content, isCorrect: false, values: { ohms: at } }),
      ).toStrictEqual(expected);
    },
  );

  it.each([
    {
      at: 6,
      case: "no stop passes",
      isCorrect: false,
      ...model({ answer: 40, formula: "ohms * (12 - ohms)", max: 10, min: 0, step: 1 }),
    },
    { at: 12, case: "a right answer", isCorrect: true, ...ohm },
    { at: 12, case: "a revealed solution", isCorrect: null, ...ohm },
  ])("marks nothing for $case", ({ at, axis, content, isCorrect }) => {
    expect(practiceTarget({ axis, content, isCorrect, values: { ohms: at } })).toBeNull();
  });
});
