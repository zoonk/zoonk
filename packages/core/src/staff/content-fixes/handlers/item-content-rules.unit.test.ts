import { describe, expect, it } from "vitest";
import { generatedMultipleChoice } from "../../../library/items/_test-utils/generated-items";
import { toStoredItem } from "../../../library/items/item-content";
import { drawItemVisual } from "../../../library/items/item-visuals";
import {
  censoLiteracyTable,
  regionLiteracyChart,
} from "../../../library/quality/_test-utils/data-tables";
import { toJson } from "../_utils/resolved-change";
import { checkItemContent } from "./item-content-rules";

const madeUpChart = {
  axisStart: null,
  categories: ["Vale", "Serra"],
  categoryLabel: "Região",
  chart: "bar" as const,
  kind: "chart" as const,
  series: [{ name: "Leitores", values: [40, 60] }],
  title: "Leitores por região",
  unit: "%",
  valueLabel: "Leitores",
};

function storedQuestion(visual: Parameters<typeof generatedMultipleChoice>[0]) {
  const { content } = toStoredItem(generatedMultipleChoice(visual));
  return { content, format: "multipleChoice" as const, id: "item-1", language: "pt" };
}

describe(checkItemContent, () => {
  it("refuses a replacement whose chart names a source it wasn't drawn from", () => {
    const item = storedQuestion({});
    const cited = { ...madeUpChart, drawnFrom: null, source: "IBGE, Censo Demográfico 2022" };

    expect(
      checkItemContent({
        inPlace: false,
        item,
        sent: toJson({ ...(item.content as object), visual: cited }),
      }),
    ).toMatchObject({ problem: expect.stringContaining("isn't drawn from a `DATA` table") });
  });

  it("keeps a drawn chart as stored, and refuses one changed by hand", () => {
    const drawn = drawItemVisual({
      item: generatedMultipleChoice({ visual: regionLiteracyChart() }),
      tables: [censoLiteracyTable()],
    }).item;

    const { content } = toStoredItem(drawn);
    const item = { content, format: "multipleChoice" as const, id: "item-2", language: "pt" };
    const stored = content as { question: string; visual: { series: unknown[] } };

    expect(
      checkItemContent({
        inPlace: false,
        item,
        sent: toJson({ ...stored, question: `${stored.question} Responda.` }),
      }),
    ).toHaveProperty("after");

    expect(
      checkItemContent({
        inPlace: false,
        item,
        sent: toJson({
          ...stored,
          visual: { ...stored.visual, series: [{ name: "Literacy", values: [1, 2, 3] }] },
        }),
      }),
    ).toMatchObject({ problem: expect.stringContaining("keeps it as it is") });
  });
});
