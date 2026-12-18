import {
  engineModeFixtures,
  activityContentFixtures as fixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { checkInstrumentBases } from "../quality/instrument-bases";
import { checkLessonPrograms } from "../quality/lesson-program-checks";
import { checkActivityAnswer } from "./activity-answers";
import { activityContentSchema } from "./activity-templates";
import { verifyActivityPrograms } from "./programs/verify-activity-programs";
import { closestSlots } from "./templates/slots";
import { validateActivity } from "./validate-activity";

function codes(input: unknown) {
  const result = validateActivity(input);
  return result.ok ? [] : result.issues.map((item) => item.code);
}

describe("instrument publication and grading", () => {
  it("accepts both consistent stories but rejects a contradictory or incomplete selection", () => {
    const content = activityContentSchema.parse(fixtures.slots);
    const accepts = (...ids: string[]) => checkActivityAnswer(content, { ids, kind: "selection" });

    expect(accepts("keys", "yes")).toBe(true);
    expect(accepts("pocket", "no")).toBe(true);
    expect(accepts("pocket", "yes")).toBe(false);
    expect(accepts("keys", "no")).toBe(false);
    expect(accepts("keys", "keys")).toBe(false);
    expect(accepts("keys")).toBe(false);
    expect(closestSlots(fixtures.slots.fields, ["summary", "no"])).toStrictEqual(["pocket", "no"]);
  });

  it("declines a solved starter and cards that no complete story can use", () => {
    const { fields } = fixtures.slots;
    const { slots } = fields;

    const withSlots = (items: unknown[]) =>
      codes({ ...fixtures.slots, fields: { ...fields, slots: items } });

    expect(withSlots(slots.map((slot) => ({ ...slot, initial: slot.cards[0]?.id })))).toContain(
      "missingInteraction",
    );

    expect(
      withSlots(
        slots.map((slot) => ({
          ...slot,
          cards: slot.cards.map((card) => (card.id === "no" ? { ...card, accepted: false } : card)),
        })),
      ),
    ).toContain("answerMismatch");
  });

  it("declines overlapping rules even when the checked case has one match", () => {
    const board = fixtures.ruleBoard;
    const [rule] = board.fields.rules;
    const overlap = { ...rule, name: "Saturday rule", when: [{ fact: "day", oneOf: [1] }] };

    expect(codes({ ...board, fields: { ...board.fields, rules: [rule, overlap] } })).toContain(
      "inconsistentFields",
    );
  });

  it("declines a fact that never changes which sentence applies", () => {
    const board = fixtures.ruleBoard;

    const facts = [
      ...board.fields.facts,
      { id: "size", initial: 0, label: "Book size", options: ["Small", "Large"] },
    ];

    const inputs = [...board.check.inputs, { name: "size", value: 1 }];

    expect(
      codes({ ...board, check: { ...board.check, inputs }, fields: { ...board.fields, facts } }),
    ).toContain("missingInteraction");
  });

  it("rejects singularities between the endpoints and an uncovered lengthwise cut", () => {
    const model = engineModeFixtures.formulaModel.shapes;
    const { fields } = model;
    const variables = fields.variables.map((item) => ({ ...item, step: 1 }));
    const outputs = fields.outputs.map((item) => ({ ...item, formula: "1 / (angle - 17)" }));

    expect(
      codes({ ...model, data: { isExample: true }, fields: { outputs, variables } }),
    ).toContain("formulaFails");

    const items = fields.shapes.items.filter((item) => item.kind === "ellipse");

    expect(
      codes({ ...model, fields: { ...fields, shapes: { ...fields.shapes, items } } }),
    ).toContain("formulaFails");
  });

  it("rejects predictions that produce the same result even on a changing curve", () => {
    const model = engineModeFixtures.formulaModel.calculator;

    const outputs = [
      { formula: "(extra - 100)^2", id: "months", label: "Months" },
      { formula: "extra", id: "paid", label: "Payment" },
    ];

    const check = { ...model.check, answer: 10_000 };

    expect(codes({ ...model, check, fields: { ...model.fields, outputs } })).toContain(
      "answerMismatch",
    );
  });

  it("rejects a control with no effect and refuses oversized combinations", () => {
    const model = engineModeFixtures.formulaModel.calculator;
    const extra = { initial: 0, label: "Hours", max: 10, min: 0, name: "hours", step: 1 };

    const withExtra = (max: number) =>
      codes({
        ...model,
        fields: { ...model.fields, variables: [...model.fields.variables, { ...extra, max }] },
      });

    expect(withExtra(10)).toContain("missingInteraction");
    expect(withExtra(500)).toContain("inconsistentFields");
  });

  it("blocks visually identical choices with different keys", () => {
    const { categorize } = fixtures;
    const items = categorize.fields.items.map((item) => ({ ...item, text: "Rust" }));

    expect(codes({ ...categorize, fields: { ...categorize.fields, items } })).toContain(
      "inconsistentFields",
    );
  });

  it("allows later teaching to support an instrument and drops it if the quote changes", () => {
    const { ruleBoard } = fixtures;
    const screen = { content: ruleBoard, kind: "activity", mathItem: null, ok: true } as const;
    const text = ruleBoard.fields.rules[0]!.basis;
    const reading = { content: { text }, kind: "explanation", mathItem: null, ok: true } as const;

    expect(
      checkInstrumentBases({ allowFallback: false, converted: [screen, reading] }).problems,
    ).toStrictEqual([]);

    const changed = { ...reading, content: { text: text.replace("Sunday", "Monday") } };

    expect(
      checkInstrumentBases({ allowFallback: false, converted: [screen, changed] }),
    ).toMatchObject({
      problems: [{ code: "instrumentBasis", screen: 0 }],
      screens: [{ ok: false }, changed],
    });
  });

  it("sends an embedded board that quotes text the lesson never taught to the fix, then keeps the reading without it", () => {
    const { fields, template } = fixtures.ruleBoard;

    const reading = {
      content: { explore: { fields, template }, text: "The library opens at noon." },
      kind: "explanation",
      mathItem: null,
      ok: true,
    } as const;

    expect(checkInstrumentBases({ allowFallback: false, converted: [reading] })).toMatchObject({
      problems: [{ code: "instrumentBasis", screen: 0 }],
      screens: [reading],
    });

    expect(checkInstrumentBases({ allowFallback: true, converted: [reading] })).toStrictEqual({
      problems: [],
      screens: [{ ...reading, content: { text: reading.content.text } }],
    });
  });

  it("runs an embedded program even when the reading has no graded check", async () => {
    const { fields, template } = engineModeFixtures.codeRunner.html;
    const explore = { fields: { ...fields, expectedOutput: "Not the tree" }, template };

    const issues = await checkLessonPrograms([
      { content: { explore }, kind: "explanation", mathItem: null, ok: true },
    ]);

    expect(issues).toMatchObject([{ code: "activityProgram", screen: 0 }]);
  });

  it("compares parsed HTML trees for the solution and the starter", async () => {
    const html = engineModeFixtures.codeRunner.html;

    const equivalent = {
      ...html,
      fields: { ...html.fields, starterCode: html.fields.solution.replace("<h1>", "<H1>") },
    };

    const wrong = { ...html, fields: { ...html.fields, expectedOutput: "Night Market" } };

    const results = await verifyActivityPrograms(
      [html, equivalent, wrong].map((value) => activityContentSchema.parse(value)),
    );

    expect(results.map((issues) => issues.map((issue) => issue.code))).toStrictEqual([
      [],
      ["missingInteraction"],
      ["answerMismatch"],
    ]);
  });
});
