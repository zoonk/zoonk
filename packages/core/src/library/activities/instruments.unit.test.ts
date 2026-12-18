import {
  engineModeFixtures,
  activityContentFixtures as fixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { checkInstrumentBases } from "../quality/instrument-bases";
import { checkLessonPrograms } from "../quality/lesson-program-checks";
import { checkActivityAnswer } from "./activity-answers";
import { activityContentSchema } from "./activity-templates";
import { type ActivityIssueCode } from "./define-activity-template";
import { verifyActivityPrograms } from "./programs/verify-activity-programs";
import { closestSlots } from "./templates/slots";
import { validateActivity } from "./validate-activity";

const { categorize, ruleBoard, slots } = fixtures;
const { calculator, shapes: tube } = engineModeFixtures.formulaModel;
const weekendRule = ruleBoard.fields.rules[0]!;

function withFields<TContent extends { fields: object }>(content: TContent, fields: object) {
  return { ...content, fields: { ...content.fields, ...fields } };
}

function withHours(max: number) {
  const hours = { initial: 0, label: "Hours", max, min: 0, name: "hours", step: 1 };
  return withFields(calculator, { variables: [...calculator.fields.variables, hours] });
}

function reading(text: string, explore?: unknown) {
  return {
    content: { text, ...(explore ? { explore } : {}) },
    kind: "explanation",
    mathItem: null,
    ok: true,
  } as const;
}

describe("instrument publication and grading", () => {
  it("accepts both consistent stories but rejects a contradictory or incomplete selection", () => {
    const content = activityContentSchema.parse(slots);
    const accepts = (...ids: string[]) => checkActivityAnswer(content, { ids, kind: "selection" });

    expect(accepts("keys", "yes")).toBe(true);
    expect(accepts("pocket", "no")).toBe(true);
    expect(accepts("pocket", "yes")).toBe(false);
    expect(accepts("keys", "no")).toBe(false);
    expect(accepts("keys", "keys")).toBe(false);
    expect(accepts("keys")).toBe(false);
    expect(closestSlots(slots.fields, ["summary", "no"])).toStrictEqual(["pocket", "no"]);
  });

  it.each<[string, unknown, ActivityIssueCode]>([
    [
      "a scene that starts solved",
      withFields(slots, {
        slots: slots.fields.slots.map((slot) => ({ ...slot, initial: slot.cards[0]?.id })),
      }),
      "missingInteraction",
    ],
    [
      "an accepted card no complete scene can use",
      withFields(slots, {
        slots: slots.fields.slots.map((slot) => ({
          ...slot,
          cards: slot.cards.map((card) => (card.id === "no" ? { ...card, accepted: false } : card)),
        })),
      }),
      "answerMismatch",
    ],
    [
      "rules that overlap away from the checked case",
      withFields(ruleBoard, {
        rules: [
          weekendRule,
          { ...weekendRule, name: "Saturday rule", when: [{ fact: "day", oneOf: [1] }] },
        ],
      }),
      "inconsistentFields",
    ],
    [
      "a fact that never changes which sentence applies",
      {
        ...withFields(ruleBoard, {
          facts: [
            ...ruleBoard.fields.facts,
            { id: "size", initial: 0, label: "Book size", options: ["Small", "Large"] },
          ],
        }),
        check: {
          ...ruleBoard.check,
          inputs: [...ruleBoard.check.inputs, { name: "size", value: 1 }],
        },
      },
      "missingInteraction",
    ],
    [
      "a formula undefined between its endpoints",
      {
        ...tube,
        data: { isExample: true },
        fields: {
          outputs: tube.fields.outputs.map((item) => ({ ...item, formula: "1 / (angle - 17)" })),
          variables: tube.fields.variables.map((item) => ({ ...item, step: 1 })),
        },
      },
      "formulaFails",
    ],
    [
      "a control position that draws nothing",
      withFields(tube, {
        shapes: {
          ...tube.fields.shapes,
          items: tube.fields.shapes.items.filter((item) => item.kind === "ellipse"),
        },
      }),
      "formulaFails",
    ],
    [
      "two labels a phone draws over each other",
      withFields(tube, {
        shapes: {
          ...tube.fields.shapes,
          items: [
            ...tube.fields.shapes.items,
            { kind: "text", size: "10", text: "Loading dock", x: "20", y: "190" },
            { kind: "text", size: "10", text: "Eastward", x: "60", y: "186" },
          ],
        },
      }),
      "inconsistentFields",
    ],
    [
      "a prediction whose result equals the start's",
      {
        ...withFields(calculator, {
          outputs: [
            { formula: "(extra - 100)^2", id: "months", label: "Months" },
            { formula: "extra", id: "paid", label: "Payment" },
          ],
        }),
        check: { ...calculator.check, answer: 10_000 },
      },
      "answerMismatch",
    ],
    ["a control with no effect", withHours(10), "missingInteraction"],
    ["more combinations than code can prove", withHours(500), "inconsistentFields"],
    [
      "cards that look the same and belong in different groups",
      withFields(categorize, {
        items: categorize.fields.items.map((item) => ({ ...item, text: "Rust" })),
      }),
      "inconsistentFields",
    ],
  ])("declines %s", (_name, content, code) => {
    const result = validateActivity(content);

    expect(result.ok ? [] : result.issues.map((item) => item.code)).toContain(code);
  });

  it("keeps an instrument only while the lesson teaches its quote, and fixes an explore's quote before dropping it", () => {
    const { check: _check, prompt: _prompt, ...explore } = ruleBoard;
    const screen = { content: ruleBoard, kind: "activity", mathItem: null, ok: true } as const;

    const taught = reading(weekendRule.basis);
    const changed = weekendRule.basis.replace("Sunday", "Monday");

    expect(
      checkInstrumentBases({ allowFallback: false, converted: [screen, taught] }),
    ).toStrictEqual({ problems: [], screens: [screen, taught] });

    const misquoted = [screen, reading(changed, explore)];

    expect(checkInstrumentBases({ allowFallback: false, converted: misquoted })).toMatchObject({
      problems: [
        { code: "instrumentBasis", screen: 0 },
        { code: "instrumentBasis", screen: 1 },
      ],
      screens: [{ ok: false }, reading(changed, explore)],
    });

    expect(checkInstrumentBases({ allowFallback: true, converted: misquoted })).toMatchObject({
      problems: [{ code: "instrumentBasis", screen: 0 }],
      screens: [{ ok: false }, reading(changed)],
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
