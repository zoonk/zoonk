import { activityContentFixtures as fixtures } from "@zoonk/testing/fixtures/activity-contents";
import { samplePractice } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { describe, expect, it } from "vitest";
import { checkActivityAnswer } from "./activity-answers";
import { getActivityExpected } from "./activity-expected";
import { activityContentSchema } from "./activity-templates";
import { WRITING_LIMIT, readWriting } from "./templates/short-writing";
import { validateActivity } from "./validate-activity";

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
    practice: samplePractice,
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
    expect(validateActivity({ ...content, check: fixtures.play.check }).ok).toBe(false);
  });

  it.each([0, 0.01])("grades every displayed 0.5 A alike at tolerance %s", (value) => {
    const model = ohm(1);
    const check = { ...target, tolerance: { ...target.tolerance, value } };
    const content = activityContentSchema.parse({ ...model, check });

    expect(validateActivity(content).ok).toBe(true);

    for (const resistance of [11, 12, 13]) {
      expect(
        checkActivityAnswer(content, {
          inputs: [{ name: "R", value: resistance }],
          kind: "inputs",
        }),
      ).toBe(true);
    }

    const variables = model.fields.variables.map((item) => ({ ...item, initial: 11 }));

    expect(validateActivity({ ...content, fields: { ...model.fields, variables } }).ok).toBe(false);
  });
});

describe("short writing", () => {
  const { shortWriting } = fixtures;
  const { fields, practice } = shortWriting;

  const parts = [
    ...fields.parts,
    { id: "subject", label: "Subject", sample: "Prices for the customer" },
  ];

  const read = (message: string, subject?: string) =>
    readWriting(
      { ...fields, parts },
      { kind: "assignment", pairs: { message, ...(subject && { subject }) } },
    );

  it("keeps partial work but requires two distinct original lines within the input limit", () => {
    const message = "Sam, please send the prices.";

    expect(read(message)).toMatchObject({ complete: false, remaining: 1, valid: true });
    expect(read(message, "Anyone FREE!!!")).toMatchObject({ complete: false });
    expect(read(message, "1234")).toMatchObject({ complete: false });
    expect(read(message, message)).toMatchObject({ complete: false });
    expect(read(message, "a".repeat(WRITING_LIMIT + 1))).toMatchObject({ valid: false });

    expect(read(message, "June prices")).toMatchObject({
      complete: true,
      remaining: 0,
      valid: true,
    });
  });

  it("keeps emphasis delimiters out of the plain-text writing case", () => {
    expect(
      validateActivity({
        ...shortWriting,
        fields: { ...fields, situation: "Note: _A glossary explains terms._" },
      }),
    ).toMatchObject({ content: { fields: { situation: "Note: A glossary explains terms." } } });
  });

  it("refuses an impossible or revealed sample and any scored check", () => {
    const sample = "Sam, could you send me the price list?";

    expect(
      validateActivity({
        ...shortWriting,
        fields: { ...fields, parts: [{ ...fields.parts[0], sample: "Anyone free?" }] },
      }).ok,
    ).toBe(false);

    expect(
      validateActivity({
        ...shortWriting,
        practice: { ...practice, hints: [...practice.hints, { text: `Try writing ${sample}` }] },
      }).ok,
    ).toBe(false);

    expect(validateActivity({ ...shortWriting, check: target }).ok).toBe(false);
  });
});
