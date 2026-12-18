import { type StepKind } from "@zoonk/db";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { chapterCaseContentFixture } from "@zoonk/testing/fixtures/chapter-case";
import { describe, expect, it } from "vitest";
import {
  censoLiteracyTable,
  regionLiteracyChart,
} from "../../../library/quality/_test-utils/data-tables";
import { drawWrittenVisual } from "../../../library/quality/_utils/drawn-visuals";
import { type Json, toJson } from "../_utils/resolved-change";
import { redrawTableReads, screenContentProblem } from "./screen-content";

const tables = [censoLiteracyTable()];
const visual = drawWrittenVisual({ tables, visual: regionLiteracyChart() }).visual;

const credit = "Fonte: IBGE";

const creditedChart = {
  ...visual,
  drawnFrom: null,
  source: null,
  sourceUrl: null,
  title: "IBGE: annual survey",
};

function withCase(change: object) {
  const content = chapterCaseContentFixture();
  return { ...content, case: { ...content.case, ...change } };
}

function explanation(chart: unknown): Json {
  return toJson({
    text: "Most adults read, but how many depends on the region.",
    title: "Literacy",
    visual: chart,
  });
}

describe(screenContentProblem, () => {
  it.each([
    ["screen text", "explanation", { text: `Regional literacy rates vary.\n\n${credit}` }],
    ["a chart title", "explanation", explanation(creditedChart)],
    [
      "activity fields",
      "activity",
      {
        ...activityContentFixtures.chartReader,
        data: { isExample: true },
        fields: { ...activityContentFixtures.chartReader.fields, yLabel: credit },
      },
    ],
    ["case text", "simulation", withCase({ mission: credit })],
    [
      "a case decision's chart title",
      "simulation",
      withCase({
        beats: chapterCaseContentFixture().case.beats.map((beat) => ({
          ...beat,
          visual: creditedChart,
        })),
      }),
    ],
  ] satisfies [string, StepKind, unknown][])(
    "refuses a visible credit in %s",
    (_place, kind, value) => {
      expect(screenContentProblem({ content: toJson(value), kind, tables })).toStrictEqual(
        expect.stringContaining("credits a source"),
      );
    },
  );

  it("refuses a hand-edited figure on a case decision", () => {
    const [first, ...rest] = chapterCaseContentFixture().case.beats;
    const before = toJson(withCase({ beats: [{ ...first, visual }, ...rest] }));

    const changed = {
      ...visual,
      series: [{ name: "Taxa de alfabetização", values: [47, 85.79, 96.55] }],
    };

    const content = toJson(withCase({ beats: [{ ...first, visual: changed }, ...rest] }));

    expect(
      screenContentProblem({ before, content: before, kind: "simulation", tables: [] }),
    ).toBeNull();

    expect(screenContentProblem({ before, content, kind: "simulation", tables })).toStrictEqual(
      expect.stringContaining("differ from what table"),
    );
  });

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

describe(redrawTableReads, () => {
  const page = "00000000-0000-4000-8000-000000000000";
  const later = "99999999-9999-4999-8999-999999999999";
  const table = censoLiteracyTable();
  const chart = explanation(visual);

  const olderChart = explanation({
    ...visual,
    drawnFrom: { observations: [], sourceHash: "old", table: table.id },
  });

  it("keeps a cited screen's citation once it first draws from a table", () => {
    expect(
      redrawTableReads({ after: [chart], before: [], citedSourceId: page, reads: [], tables }),
    ).toStrictEqual([
      { contentHash: null, sourceId: page },
      { contentHash: table.sourceHash, sourceId: table.sourceId },
    ]);
  });

  it("reads a table at any version when the screen and a variant draw different ones", () => {
    expect(
      redrawTableReads({
        after: [olderChart, chart],
        before: [olderChart, olderChart],
        citedSourceId: null,
        reads: [
          { contentHash: "old", sourceId: table.sourceId },
          { contentHash: "x", sourceId: later },
        ],
        tables,
      }),
    ).toStrictEqual([
      { contentHash: null, sourceId: table.sourceId },
      { contentHash: "x", sourceId: later },
    ]);
  });
});
