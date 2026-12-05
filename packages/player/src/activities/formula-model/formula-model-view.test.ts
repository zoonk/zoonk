import { engineModeFixtures } from "@zoonk/testing/fixtures/activity-contents";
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
  it("reads each change off the rounded readouts", () => {
    expect(changes(viewAt(simulation, { sliders: { angle: 45, speed: 20 } }))).toStrictEqual({
      distance: "+5.5",
      peak: "+5.1",
    });
  });
});
