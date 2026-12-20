import { engineModeFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { numericCheck } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { formatLocalizedNumber } from "@zoonk/utils/localized-number";
import { describe, expect, it } from "vitest";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { type ModelValues } from "../_utils/formula-model";
import { modelView, startingModel } from "./formula-model-view";

const content = { ...engineModeFixtures.formulaModel.scenario, template: "formulaModel" as const };

const simulation = {
  ...engineModeFixtures.formulaModel.simulation,
  template: "formulaModel" as const,
};

const ohmsLaw = {
  ...simulation,
  check: numericCheck(0.5, {
    inputs: [{ name: "resistance", value: 12 }],
    output: "current",
    unit: "A",
  }),
  fields: {
    outputs: [{ formula: "6 / resistance", id: "current", label: "Current", unit: "A" }],
    variables: [
      {
        initial: 30,
        label: "Total resistance",
        max: 30,
        min: 6,
        name: "resistance",
        step: 2,
        unit: "Ω",
      },
    ],
  },
  practice: {
    bridge: { text: "A 6 V battery powers a lamp.", title: "Let’s adjust a lamp." },
    hints: [{ text: "Watch the reading above the graph." }],
  },
};

function viewAt(
  model: Parameters<typeof modelView>[0]["content"],
  { events = {}, sliders }: { events?: ModelValues; sliders: ModelValues },
) {
  const [axis] = model.fields.variables;
  const [charted] = model.fields.outputs;

  if (!axis || !charted) {
    throw new Error("The model needs a variable and an output");
  }

  return modelView({
    axis,
    charted,
    content: model,
    events,
    outputAt: (output, at) => computeActivityValue(model, { inputs: at, output: output.id }),
    sliders,
  });
}

function changes(view: ReturnType<typeof modelView>) {
  return Object.fromEntries(
    view.readouts.map(({ change, output }) => [
      output.id,
      change &&
        formatLocalizedNumber({
          locale: "en",
          maximumFractionDigits: change.digits,
          signed: true,
          value: change.amount,
        }),
    ]),
  );
}

describe(startingModel, () => {
  it("opens at the check's inputs only once the screen is checked", () => {
    expect(startingModel({ content, phase: "answering" })).toStrictEqual({
      events: { rentUp: 0 },
      sliders: { price: 3 },
    });

    expect(startingModel({ content, phase: "checked" })).toStrictEqual({
      events: { rentUp: 1 },
      sliders: { price: 4 },
    });
  });
});

describe(modelView, () => {
  it("leaves a slider's move to its own label and the curve", () => {
    expect(changes(viewAt(simulation, { sliders: { angle: 45, speed: 20 } }))).toStrictEqual({
      distance: null,
      peak: null,
    });
  });

  it("compares a what-if switch with the switch off, by the difference of the shown readings", () => {
    const secondCell = {
      ...ohmsLaw,
      fields: {
        ...ohmsLaw.fields,
        events: [{ label: "Add a 1 V cell", name: "cell" }],
        outputs: [
          { formula: "(6 + cell) / resistance", id: "current", label: "Current", unit: "A" },
        ],
      },
    };

    expect(
      changes(viewAt(secondCell, { events: { cell: 1 }, sliders: { resistance: 12 } })),
    ).toStrictEqual({ current: "+0.1" });

    expect(
      changes(viewAt(secondCell, { events: { cell: 1 }, sliders: { resistance: 22 } })),
    ).toStrictEqual({ current: null });
  });
});
