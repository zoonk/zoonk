import { describe, expect, it } from "vitest";
import { validateExploreActivity } from "../../library/activities/validate-activity";
import { toFigureContent } from "./figure-template";
import { findQuotedSentence } from "./propose-teaching-change";

const MESSAGE = "Thanks! For visuals, do mathematical visuals. Also, what's a unit vector?";

describe("the learner's sentence on a change card", () => {
  it("is cut from their message as they wrote it, whatever case the buddy copied it in", () => {
    expect(
      findQuotedSentence({ message: MESSAGE, sentence: "for visuals, do mathematical visuals." }),
    ).toBe("For visuals, do mathematical visuals");
  });

  it("is refused when the buddy reworded it", () => {
    expect(
      findQuotedSentence({ message: MESSAGE, sentence: "Use mathematical diagrams for visuals" }),
    ).toBeNull();
  });
});

const VECTOR = {
  outputs: [{ formula: "sqrt(east ^ 2 + north ^ 2)", id: "size", label: "Size", unit: "steps" }],
  shapes: {
    alt: "An arrow from A to B, 4 steps east and 2 north.",
    items: [
      { kind: "line", tone: "secondary", x: "40", x2: "300", y: "170", y2: "170" },
      { kind: "line", x: "40", x2: "40 + 30 * east", y: "170", y2: "170 - 30 * north" },
      {
        kind: "text",
        size: "12",
        text: "B",
        tone: "ink",
        x: "44 + 30 * east",
        y: "162 - 30 * north",
      },
    ],
  },
  variables: [
    { initial: 4, label: "East", max: 8, min: 1, name: "east", step: 1, unit: "steps" },
    { initial: 2, label: "North", max: 4, min: 0, name: "north", step: 1, unit: "steps" },
  ],
};

describe("a drawn figure", () => {
  it("keeps a diagram's drawing when the model also filled a plot", () => {
    const content = toFigureContent({
      fields: { ...VECTOR, compareAt: 2, plot: { x: "east", y: "size" } },
      form: "diagram",
    });

    expect(validateExploreActivity(content)).toMatchObject({ ok: true });
  });

  it("shows a chart's numbers as the screen's example", () => {
    const plot = { x: "east", y: "size" };
    const { shapes: _drawing, ...sliders } = VECTOR;
    const content = toFigureContent({ fields: { ...VECTOR, plot }, form: "chart" });

    expect(content).toStrictEqual({
      data: { isExample: true },
      fields: { ...sliders, plot },
      template: "formulaModel",
    });

    expect(validateExploreActivity(content)).toMatchObject({ ok: true });
  });
});
