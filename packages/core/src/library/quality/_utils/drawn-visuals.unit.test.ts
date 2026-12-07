import { type WrittenVisual } from "@zoonk/ai/tasks/visuals/visual-schema";
import { describe, expect, it } from "vitest";
import { censoLiteracyTable, regionLiteracyChart } from "../_test-utils/data-tables";
import { checkDrawnVisual, drawWrittenVisual } from "./drawn-visuals";
import { findUnboundSourceCredit } from "./source-credit";

const tables = [censoLiteracyTable()];

const exampleChart = {
  axisStart: null,
  categories: ["Norte", "Nordeste"],
  categoryLabel: "Região",
  chart: "bar" as const,
  kind: "chart" as const,
  series: [{ name: "Analfabetismo", values: [11.7, 2.9] }],
  title: "Taxa de analfabetismo por região",
  unit: "%",
  valueLabel: "Taxa",
};

function yearPlot(x: number) {
  return {
    kind: "plot" as const,
    series: [
      {
        mark: "lineWithPoints" as const,
        name: "Brasil",
        points: [
          { label: "Different year", observation: "y1", x: 2010 },
          { label: null, observation: "y2", x },
        ],
      },
    ],
    table: "censo-2022-literacy",
    title: "Literacy in Brazil",
    xLabel: "Year",
    xUnit: null,
    yLabel: "Literacy rate",
  };
}

describe(drawWrittenVisual, () => {
  it("refuses a chart that names a census it wasn't drawn from", () => {
    const cited = { ...exampleChart, source: "IBGE, Censo Demográfico 2022" } as WrittenVisual;

    expect(drawWrittenVisual({ tables, visual: cited }).problems).toStrictEqual([
      expect.stringContaining('names a source ("IBGE, Censo Demográfico 2022")'),
    ]);

    expect(drawWrittenVisual({ tables: [], visual: cited }).problems).toHaveLength(1);
  });

  it("keeps made-up numbers as an example that names no source", () => {
    expect(drawWrittenVisual({ tables, visual: exampleChart })).toStrictEqual({
      problems: [],
      table: null,
      visual: { ...exampleChart, drawnFrom: null, source: null, sourceUrl: null },
    });
  });

  it("copies the published cells, unit, source and official page into the chart", () => {
    const visual = regionLiteracyChart({ categories: ["South", "Northeast", "North"] });
    const drawn = drawWrittenVisual({ tables, visual });

    expect(drawn.problems).toStrictEqual([]);

    expect(drawn.visual).toMatchObject({
      categories: ["Norte", "Nordeste", "Sul"],
      drawnFrom: {
        observations: [["o1", "o2", "o4"]],
        sourceHash: "hash-10091",
        table: "censo-2022-literacy",
      },
      series: [{ name: "Taxa de alfabetização", values: [91.84, 85.79, 96.55] }],
      source: "IBGE, Censo Demográfico 2022",
      sourceUrl: "https://sidra.ibge.gov.br/tabela/10091",
      unit: "%",
    });
  });

  it("labels series from their shared rows and aligns categories by column", () => {
    const table = censoLiteracyTable({
      observations: [
        { column: "2010", id: "n1", printed: "80", row: "Norte", status: "value", value: 80 },
        { column: "2022", id: "n2", printed: "91", row: "Norte", status: "value", value: 91 },
        { column: "2010", id: "s1", printed: "92", row: "Sul", status: "value", value: 92 },
        { column: "2022", id: "s2", printed: "96", row: "Sul", status: "value", value: 96 },
      ],
    });

    const series = [
      { name: "South", observations: ["n1", "n2"] },
      { name: "North", observations: ["s1", "s2"] },
    ];

    expect(
      drawWrittenVisual({ tables: [table], visual: regionLiteracyChart({ series }) }),
    ).toMatchObject({
      problems: [],
      visual: {
        categories: ["2010", "2022"],
        series: [
          { name: "Norte", values: [80, 91] },
          { name: "Sul", values: [92, 96] },
        ],
      },
    });

    const misaligned = [series[0]!, { ...series[1]!, observations: ["s2", "s1"] }];

    expect(
      drawWrittenVisual({ tables: [table], visual: regionLiteracyChart({ series: misaligned }) })
        .visual,
    ).toBeNull();
  });

  it("names the period when the publication doesn't", () => {
    const survey = censoLiteracyTable({ period: "2023", publication: "PNAD Contínua" });
    const drawn = drawWrittenVisual({ tables: [survey], visual: regionLiteracyChart() });

    expect(drawn.visual).toMatchObject({ source: "IBGE, PNAD Contínua, 2023" });
  });

  it.each([
    ["a table DATA doesn't have", { table: "pnad-2022" }, "which isn't in `DATA`"],
    [
      "a cell the table doesn't have",
      { series: [{ name: "Literacy", observations: ["o1", "o2", "o99"] }] },
      'cell "o99", which table "censo-2022-literacy" doesn\'t have',
    ],
    [
      "a suppressed cell",
      { series: [{ name: "Literacy", observations: ["o1", "o2", "o6"] }] },
      "publishes as suppressed",
    ],
    [
      "a category instead of a number",
      { series: [{ name: "Literacy", observations: ["o1", "o2", "o7"] }] },
      "publishes as a category",
    ],
    [
      "the same cell twice",
      { series: [{ name: "Literacy", observations: ["o1", "o2", "o2"] }] },
      'shows cell "o2" twice',
    ],
  ])("refuses %s and draws nothing", (_case, attrs, problem) => {
    const drawn = drawWrittenVisual({ tables, visual: regionLiteracyChart(attrs) });

    expect(drawn.visual).toBeNull();
    expect(drawn.problems).toStrictEqual([expect.stringContaining(problem)]);
  });

  it("tells a writer without DATA to make the chart an example", () => {
    expect(drawWrittenVisual({ tables: [], visual: regionLiteracyChart() }).problems).toStrictEqual(
      [expect.stringContaining("no `DATA` is given")],
    );
  });

  it("places a plot's points at the year their cells name", () => {
    const yearly = censoLiteracyTable({
      observations: [
        {
          column: null,
          id: "y1",
          printed: "88.4",
          row: "Ano de 2010",
          status: "value",
          value: 88.4,
        },
        { column: null, id: "y2", printed: "93.0", row: "2022", status: "value", value: 93 },
      ],
    });

    expect(drawWrittenVisual({ tables: [yearly], visual: yearPlot(2022) }).visual).toMatchObject({
      references: [],
      series: [
        {
          points: [
            { label: "Ano de 2010", x: 2010, y: 88.4 },
            { label: null, x: 2022, y: 93 },
          ],
        },
      ],
      yUnit: "%",
    });

    expect(drawWrittenVisual({ tables: [yearly], visual: yearPlot(2020) }).problems).toStrictEqual([
      expect.stringContaining("at x 2020, but its row and column name 2022"),
    ]);
  });
});

describe(checkDrawnVisual, () => {
  const drawn = drawWrittenVisual({ tables, visual: regionLiteracyChart() }).visual;

  it("passes a stored chart that still matches its table's cells", () => {
    expect(drawn && checkDrawnVisual({ tables, visual: drawn })).toStrictEqual([]);
  });

  it("refuses a stored chart whose values were changed by hand", () => {
    const edited = drawn?.kind === "chart" && {
      ...drawn,
      series: [{ name: "Literacy", values: [91.84, 88, 96.55] }],
    };

    expect(edited && checkDrawnVisual({ tables, visual: edited })).toStrictEqual([
      expect.stringContaining('differ from what table "censo-2022-literacy" publishes'),
    ]);
  });

  it("refuses a stored chart whose category labels were swapped", () => {
    const edited = drawn?.kind === "chart" && {
      ...drawn,
      categories: ["Sul", "Nordeste", "Norte"],
    };

    expect(edited && checkDrawnVisual({ tables, visual: edited })).toStrictEqual([
      expect.stringContaining('differ from what table "censo-2022-literacy" publishes'),
    ]);
  });

  it("refuses a stored source with no table behind it", () => {
    expect(
      checkDrawnVisual({
        tables,
        visual: { ...exampleChart, drawnFrom: null, source: "IBGE, Censo Demográfico 2022" },
      }),
    ).toStrictEqual([expect.stringContaining("isn't drawn from a `DATA` table")]);
  });
});

describe(findUnboundSourceCredit, () => {
  const madeUp = { ...exampleChart, drawnFrom: null, source: null };

  it("catches a source credited in the words beside made-up numbers", () => {
    expect(
      findUnboundSourceCredit({
        texts: ["População residente em 2022.\nFonte: IBGE."],
        visual: madeUp,
      }),
    ).toContain('("Fonte: IBGE.")');
  });

  it("allows the core-filled caption and refuses a second credit in the text", () => {
    const drawn = drawWrittenVisual({ tables, visual: regionLiteracyChart() }).visual;

    const prose = findUnboundSourceCredit({
      texts: ["IBGE publishes census data."],
      visual: madeUp,
    });

    expect(prose).toBeNull();
    expect(findUnboundSourceCredit({ texts: [], visual: drawn })).toBeNull();

    expect(findUnboundSourceCredit({ texts: ["Source: IBGE"], visual: drawn })).toContain(
      "Source: IBGE",
    );
  });
});
