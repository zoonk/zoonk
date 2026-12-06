import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { censoLiteracyTable } from "../quality/_test-utils/data-tables";
import { checkDrawnActivityData, drawActivityData } from "./activity-data";
import { validateActivity } from "./validate-activity";

const decades = censoLiteracyTable({
  observations: [1960, 1970, 2010, 2020].map((year, index) => ({
    column: null,
    id: `y${index}`,
    printed: String(300 + index * 30),
    row: String(year),
    status: "value" as const,
    value: 300 + index * 30,
  })),
  unit: "ppm",
});

const tables = [decades];
const observations = ["y0", "y1", "y2", "y3"];

function chartReader(data: object) {
  return { ...activityContentFixtures.chartReader, data };
}

describe(drawActivityData, () => {
  it("refuses a writer's stored-shaped citation and binding", () => {
    const drawn = drawActivityData({
      content: chartReader({
        drawnFrom: { observations, sourceHash: decades.sourceHash, table: "missing" },
        source: { publisher: "IBGE", title: "Censo Demográfico 2022", url: decades.url },
      }),
      tables,
    });

    expect(drawn.problems).toStrictEqual([expect.stringContaining("The activity's data")]);
  });

  it("refuses a credit in an activity's own fields", () => {
    const content = chartReader({ isExample: true });

    const drawn = drawActivityData({
      content: { ...content, fields: { ...content.fields, yLabel: "Quelle: IBGE" } },
      tables,
    });

    expect(drawn.problems).toStrictEqual([expect.stringContaining("Quelle: IBGE")]);
  });

  it("fills a chart reader's points from the table's cells and names the table as its source", () => {
    const drawn = drawActivityData({
      content: chartReader({ observations, table: decades.id }),
      tables,
    });

    expect(drawn.problems).toStrictEqual([]);

    expect(drawn.content).toMatchObject({
      data: {
        drawnFrom: { observations, sourceHash: decades.sourceHash, table: decades.id },
        source: { publisher: "IBGE", title: "Censo Demográfico 2022", url: decades.url },
      },
      fields: {
        points: [
          { x: 1960, y: 300 },
          { x: 1970, y: 330 },
          { x: 2010, y: 360 },
          { x: 2020, y: 390 },
        ],
        yUnit: "ppm",
      },
    });

    expect(validateActivity(drawn.content).ok).toBe(true);
  });

  it("refuses cells that don't match the points, and a template that can't show a table", () => {
    const short = drawActivityData({
      content: chartReader({ observations: ["y0", "y1"], table: decades.id }),
      tables,
    });

    const misplaced = drawActivityData({
      content: chartReader({ observations: ["y1", "y0", "y2", "y3"], table: decades.id }),
      tables,
    });

    const distribution = drawActivityData({
      content: {
        ...activityContentFixtures.distributionExplorer,
        data: { observations, table: decades.id },
      },
      tables,
    });

    expect(short.problems).toStrictEqual([expect.stringContaining("shows 4 values but names 2")]);
    expect(misplaced.problems).toContainEqual(expect.stringContaining("sits at x 1960"));
    expect(distribution.problems).toStrictEqual([expect.stringContaining("can't show a table's")]);
  });

  it("checks a stored activity against its table again", () => {
    const { content } = drawActivityData({
      content: chartReader({ observations, table: decades.id }),
      tables,
    });

    const edited = structuredClone(content) as ReturnType<typeof chartReader> & {
      fields: { points: { x: number; y: number }[] };
    };

    edited.fields.points[0] = { x: 1960, y: 299 };

    expect(checkDrawnActivityData({ content, tables })).toStrictEqual([]);

    expect(checkDrawnActivityData({ content: edited, tables })).toStrictEqual([
      expect.stringContaining("differ from what table"),
    ]);
  });
});
