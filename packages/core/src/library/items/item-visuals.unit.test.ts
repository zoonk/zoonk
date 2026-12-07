import { describe, expect, it } from "vitest";
import { censoLiteracyTable, regionLiteracyChart } from "../quality/_test-utils/data-tables";
import { generatedMultipleChoice } from "./_test-utils/generated-items";
import { drawItemVisual } from "./item-visuals";

const table = censoLiteracyTable();

describe(drawItemVisual, () => {
  it("draws a question's chart before its key check, and checks it again before it's stored", () => {
    const written = generatedMultipleChoice({ visual: regionLiteracyChart() });
    const first = drawItemVisual({ item: written, tables: [table] });

    expect(first).toMatchObject({
      item: { visual: { series: [{ values: [91.84, 85.79, 96.55] }], sourceUrl: table.url } },
      problems: [],
      table,
    });

    expect(drawItemVisual({ item: first.item, tables: [table] })).toStrictEqual(first);

    const edited = structuredClone(first.item);

    if (!("visual" in edited) || edited.visual?.kind !== "chart" || "table" in edited.visual) {
      throw new Error("The drawn question shows a chart");
    }

    edited.visual.series = [{ name: "Literacy", values: [1, 2, 3] }];

    expect(drawItemVisual({ item: edited, tables: [table] }).problems).toStrictEqual([
      expect.stringContaining("differ from what table"),
    ]);
  });

  it("drops a question whose chart names a table it wasn't given", () => {
    const written = generatedMultipleChoice({ visual: regionLiteracyChart() });

    expect(drawItemVisual({ item: written, tables: [] }).problems).toStrictEqual([
      expect.stringContaining("no `DATA` is given"),
    ]);
  });
});
