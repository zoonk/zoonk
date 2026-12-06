import { describe, expect, it } from "vitest";
import {
  censoLiteracyTable,
  regionLiteracyChart,
} from "../../../library/quality/_test-utils/data-tables";
import { drawWrittenVisual } from "../../../library/quality/_utils/drawn-visuals";
import { type Json, toJson } from "../_utils/resolved-change";
import { screenContentProblem } from "./screen-content";

const tables = [censoLiteracyTable()];
const visual = drawWrittenVisual({ tables, visual: regionLiteracyChart() }).visual;

function explanation(chart: unknown): Json {
  return toJson({
    text: "Most adults read, but how many depends on the region.",
    title: "Literacy",
    visual: chart,
  });
}

describe(screenContentProblem, () => {
  it("refuses a replacement chart that names a source without its table", () => {
    const cited = { ...visual, drawnFrom: null };

    expect(
      screenContentProblem({ content: explanation(cited), kind: "explanation", tables }),
    ).toContain("isn't drawn from a `DATA` table");
  });

  it("checks a drawn chart against its table, unless the screen keeps it as it was", () => {
    const content = explanation(visual);

    const edited = explanation({
      ...visual,
      series: [{ name: "Literacy", values: [90, 85.79, 96.55] }],
    });

    expect(screenContentProblem({ content, kind: "explanation", tables })).toBeNull();

    expect(
      screenContentProblem({ before: content, content, kind: "explanation", tables: [] }),
    ).toBeNull();

    expect(
      screenContentProblem({ before: content, content: edited, kind: "explanation", tables }),
    ).toContain("differ from what table");
  });
});
