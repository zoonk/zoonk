import { activityContentFixtures as fixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { checkActivityAnswer } from "./activity-answers";
import { getActivityExpected } from "./activity-expected";
import { activityContentSchema, getActivityTemplate } from "./activity-templates";
import { validateActivity } from "./validate-activity";

const { sheet } = fixtures;

const target = {
  answer: 0.5,
  explanation: "Current falls as resistance rises.",
  inputs: [{ name: "R", value: 12 }],
  kind: "numeric",
  question: "Set the current.",
  tolerance: { kind: "absolute", value: 0 },
};

function ohm(step: number) {
  return {
    ...fixtures.formulaModel,
    check: target,
    fields: {
      outputs: [{ formula: "6/R", id: "i", label: "Current" }],
      variables: [{ initial: 30, label: "Resistance", max: 30, min: 10, name: "R", step }],
    },
    practice: sheet.practice,
  };
}

describe("practice controls", () => {
  it("requires a reachable slider setting and grades the position instead of a claimed result", () => {
    const content = activityContentSchema.parse(ohm(2));

    const grade = (value: number) =>
      checkActivityAnswer(content, { inputs: [{ name: "R", value }], kind: "inputs" });

    expect(validateActivity(ohm(5)).ok).toBe(false);
    expect(validateActivity(content).ok).toBe(true);
    expect(checkActivityAnswer(content, { kind: "numeric", value: 0.5 })).toBe(false);

    expect(getActivityExpected(content)).toMatchObject({
      inputs: [{ name: "R", value: 12 }],
      kind: "numeric",
      value: 0.5,
    });

    expect(grade(12)).toBe(true);
    expect(grade(14)).toBe(false);
    expect(validateActivity({ ...content, check: sheet.check }).ok).toBe(false);
  });

  it("uses the handle and angle steps chosen by the canvases", () => {
    const distribution = activityContentSchema.parse({
      ...fixtures.distributionExplorer,
      practice: sheet.practice,
    });

    const circle = activityContentSchema.parse({
      ...fixtures.unitCircle,
      practice: sheet.practice,
    });

    const fields = fixtures.distributionExplorer.fields;
    const unreachable = { ...fields, target: { from: 70.00001, to: 130 } };

    expect(validateActivity({ ...distribution, fields: unreachable }).ok).toBe(false);

    expect(
      checkActivityAnswer(distribution, {
        inputs: [
          { name: "from", value: 70 },
          { name: "to", value: 130 },
        ],
        kind: "inputs",
      }),
    ).toBe(true);

    expect(
      checkActivityAnswer(distribution, {
        inputs: [
          { name: "from", value: 70.00001 },
          { name: "to", value: 130 },
        ],
        kind: "inputs",
      }),
    ).toBe(false);

    expect(
      checkActivityAnswer(circle, { inputs: [{ name: "angle", value: 30 }], kind: "inputs" }),
    ).toBe(true);

    expect(checkActivityAnswer(circle, { kind: "numeric", value: 0.5 })).toBe(false);

    expect(
      validateActivity({
        ...circle,
        check: { ...fixtures.unitCircle.check, inputs: [{ name: "angle", value: 30.01 }] },
      }).ok,
    ).toBe(false);
  });

  it("accepts either extreme and computes the projection from the actual split", () => {
    const read = (leisure: number, savings: number) =>
      getActivityTemplate("sheet")?.read(sheet.fields, { leisure, savings });

    expect(read(300, 0)).toMatchObject({
      complete: true,
      readings: { derived: [{ value: 0 }], unit: "BRL" },
      valid: true,
    });

    expect(read(0, 300)).toMatchObject({
      complete: true,
      readings: { derived: [{ value: 1800 }] },
      valid: true,
    });

    expect(read(0, 150)).toMatchObject({
      complete: false,
      readings: { remainder: 150 },
      valid: true,
    });

    expect(read(600, 0)).toMatchObject({
      complete: false,
      readings: { remainder: -300 },
      valid: false,
    });

    expect(read(325, -25)).toBeNull();
    expect(validateActivity({ ...sheet, fields: { ...sheet.fields, total: 2425 } }).ok).toBe(false);
  });

  it("grades the missing amount in cents and refuses a single target for a free split", () => {
    const check = { ...target, answer: 0.2, inputs: undefined };

    const fields = {
      rows: [
        { id: "a", initial: 0.1, label: "A" },
        { edit: { max: 1, min: 0, step: 0.1 }, id: "b", initial: 0, label: "B" },
      ],
      total: 0.3,
      unit: "number",
    };

    const content = activityContentSchema.parse({ ...sheet, check, fields });

    const grade = (value: number) =>
      checkActivityAnswer(content, { inputs: [{ name: "b", value }], kind: "inputs" });

    expect(validateActivity({ ...sheet, check }).ok).toBe(false);
    expect(validateActivity(content).ok).toBe(true);
    expect(grade(0.2)).toBe(true);
    expect(grade(0.3)).toBe(false);
  });
});
