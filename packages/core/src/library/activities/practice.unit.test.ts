import { activityContentFixtures as fixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { checkActivityAnswer } from "./activity-answers";
import { getActivityExpected } from "./activity-expected";
import { activityContentSchema, getActivityTemplate } from "./activity-templates";
import { WRITING_LIMIT, readWriting } from "./templates/short-writing";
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

  it("refuses to grade a leisure budget even with only one editable row", () => {
    const fields = { ...sheet.fields, derived: [], rows: sheet.fields.rows.slice(0, 3) };

    const check = {
      ...target,
      answer: 300,
      inputs: undefined,
      question: "How much do you want for leisure?",
    };

    expect(validateActivity({ ...sheet, check, fields }).ok).toBe(false);
    expect(validateActivity({ ...sheet, fields }).ok).toBe(false);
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
