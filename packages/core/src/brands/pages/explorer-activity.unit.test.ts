import { type BrandExplorer } from "@zoonk/ai/tasks/brands/write-brand-explorer";
import { describe, expect, it } from "vitest";
import { drawShapes } from "../../library/activities/templates/shapes";
import { buildExplorerActivity } from "./explorer-activity";

const KILN: BrandExplorer = {
  bars: [
    { label: "Pots in one firing", levels: [0, 70, 100] },
    { label: "Pots that crack", levels: [10, 15, 85] },
  ],
  control: { label: "How full it is", stops: ["One shelf", "Two shelves", "Packed tight"] },
  says: ["Three mugs fire evenly", "Most pots come out clean", "Glazes stick to each other"],
  start: 1,
  subject: "The kiln",
  title: "How full should you load a kiln?",
};

function barWidths(explorer: BrandExplorer, stop: number) {
  const built = buildExplorerActivity(explorer);

  if (!built.ok || built.content.template !== "formulaModel" || !built.content.fields.shapes) {
    throw new Error("The piece should be a drawing");
  }

  const drawn = drawShapes(built.content.fields.shapes, { stop }) ?? [];

  return drawn.flatMap((mark) =>
    mark.kind === "rectangle" && mark.tone !== "ink" ? [Math.round(mark.width)] : [],
  );
}

function isBuiltWith(line: string) {
  return buildExplorerActivity({ ...KILN, says: [line, ...KILN.says.slice(1)] }).ok;
}

describe(buildExplorerActivity, () => {
  it("draws each bar as full as its levels say at every stop", () => {
    expect([0, 1, 2].map((stop) => barWidths(KILN, stop))).toStrictEqual([
      [4, 35],
      [222, 51],
      [316, 269],
    ]);
  });

  it("refuses a price, a share or a figure, which would read as the company's own", () => {
    expect(isBuiltWith("You save $40")).toBe(false);
    expect(isBuiltWith("Half of 200 pots crack")).toBe(false);
    expect(isBuiltWith("Every pot survives")).toBe(true);
  });

  it("lets a scene repeat the number its own stop is named by", () => {
    const stops = ["1 shelf", "2 shelves", "Packed tight"];
    const says = ["Three mugs fire evenly", "2 shelves fire evenly", "Glazes stick"];

    expect(buildExplorerActivity({ ...KILN, control: { ...KILN.control, stops }, says }).ok).toBe(
      true,
    );
  });

  it("refuses a piece where nothing visibly moves or a stop has no sentence", () => {
    const still = KILN.bars.map((bar) => ({ ...bar, levels: [50, 50, 50] }));

    expect(buildExplorerActivity({ ...KILN, bars: still }).ok).toBe(false);
    expect(buildExplorerActivity({ ...KILN, says: KILN.says.slice(1) }).ok).toBe(false);
  });
});
