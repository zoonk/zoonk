import { describe, expect, it } from "vitest";
import { spectralColor } from "./_utils/spectral-color";
import { drawShapes, findLabelClash } from "./shapes";

describe(spectralColor, () => {
  it("draws hydrogen's lines in the colors a learner sees through a spectroscope", () => {
    expect(spectralColor(656)).toBe("rgb(255 0 0)");
    expect(spectralColor(486)).toBe("rgb(0 239 255)");
    expect(spectralColor(434)).toMatch(/^rgb\(\d+ 0 255\)$/u);
  });

  it("colors a drawn line by its wavelength", () => {
    const drawn = drawShapes(
      {
        alt: "A hydrogen line",
        items: [{ kind: "line", wavelength: 656, x: "200", x2: "200", y: "20", y2: "60" }],
      },
      {},
    );

    expect(drawn?.[0]?.color).toBe("rgb(255 0 0)");
  });
});

function clash(items: Parameters<typeof drawShapes>[0]["items"]) {
  const drawn = drawShapes({ alt: "An energy diagram", items }, {});

  if (!drawn) {
    throw new Error("The test drawing doesn't draw");
  }

  return findLabelClash(drawn);
}

describe(findLabelClash, () => {
  const label = {
    kind: "text",
    size: "10",
    text: "Higher allowed energy",
    x: "204",
    y: "116",
  } as const;

  it("finds a marker that sits on a label", () => {
    expect(
      clash([
        label,
        { description: "The atom", kind: "ellipse", rx: "6", ry: "6", x: "285", y: "120" },
      ]),
    ).toStrictEqual(['label "Higher allowed energy"', 'the ellipse "The atom"']);
  });

  it("finds a box whose edge crosses a label", () => {
    expect(
      clash([{ height: "40", kind: "rectangle", width: "40", x: "250", y: "100" }, label]),
    ).toStrictEqual(['label "Higher allowed energy"', "the rectangle at (250, 100)"]);
  });

  it("keeps a label written inside the shape it names", () => {
    expect(
      clash([
        { height: "50", kind: "rectangle", tone: "ink", width: "60", x: "196", y: "90" },
        { kind: "ellipse", rx: "100", ry: "40", x: "100", y: "100" },
        { ...label, x: "40", y: "104" },
        { ...label, text: "Higher" },
      ]),
    ).toBeNull();
  });

  it("finds a shape drawn over a label it holds", () => {
    expect(
      clash([
        { ...label, text: "Higher" },
        { height: "50", kind: "rectangle", tone: "background", width: "60", x: "196", y: "90" },
      ]),
    ).toStrictEqual(['label "Higher"', "the rectangle at (196, 90)"]);
  });
});
