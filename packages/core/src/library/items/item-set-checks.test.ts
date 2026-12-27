import { type WrittenItemSet } from "@zoonk/ai/tasks/items/write-item-set";
import { brazilRegionsMapFixture } from "@zoonk/testing/fixtures/map-visuals";
import { pressurePlotFixture } from "@zoonk/testing/fixtures/plot-visuals";
import { describe, expect, it } from "vitest";
import { writtenItemSet } from "./_test-utils/generated-items";
import { checkWrittenItemSet, drawWrittenItemSet, repairWrittenItemSet } from "./item-set-checks";

const CHART = {
  axisStart: null,
  categories: ["2024", "2025"],
  categoryLabel: "Year",
  chart: "bar" as const,
  kind: "chart" as const,
  series: [{ name: "Main branch", values: [300, 400] }],
  title: "Library visits",
  unit: null,
  valueLabel: "Visits",
};

function drawn(set: WrittenItemSet) {
  return drawWrittenItemSet({ set, tables: [] }).set;
}

function checkVisualEvidence(visual: WrittenItemSet["visual"], evidence: string[]) {
  const set = writtenItemSet({ kind: "chart", text: "", visual });
  const [first] = set.questions;

  return checkWrittenItemSet({
    language: "pt",
    set: drawn({ ...set, questions: evidence.map((quote) => ({ ...first!, evidence: quote })) }),
    skillCount: 2,
  });
}

describe(repairWrittenItemSet, () => {
  it("takes em dashes out of the stimulus and calls a set with a chart a chart set", () => {
    const repaired = repairWrittenItemSet({
      language: "en",
      set: writtenItemSet({
        text: "Visits rose — mostly families.",
        title: "Sundays — a test",
        visual: CHART,
      }),
    });

    expect(repaired).toMatchObject({
      kind: "chart",
      text: "Visits rose, mostly families.",
      title: "Sundays, a test",
    });
  });

  it("repairs each question's evidence as it repairs the stimulus, so a faithful quote still matches", () => {
    const set = writtenItemSet();
    const [first, second, third] = set.questions;

    const repaired = repairWrittenItemSet({
      language: "en",
      set: {
        ...set,
        questions: [
          { ...first!, evidence: "The town has 10^3 readers — most of them families." },
          { ...second!, evidence: "10^3 readers" },
          third!,
        ],
        text: `${set.text} The town has 10^3 readers — most of them families.`,
      },
    });

    expect(repaired.questions.map((question) => question.evidence)).toStrictEqual([
      "The town has $10^{3}$ readers, most of them families.",
      "$10^{3}$ readers",
      third!.evidence,
    ]);

    expect(
      checkWrittenItemSet({ language: "en", set: drawn(repaired), skillCount: 2 }),
    ).toStrictEqual({ questions: [[], [], []], set: [] });
  });
});

describe(checkWrittenItemSet, () => {
  it("refuses a source credit in a text stimulus", () => {
    const written = writtenItemSet();
    const set = drawn({ ...written, text: `${written.text}\n\nSource: IBGE` });

    expect(checkWrittenItemSet({ language: "en", set, skillCount: 2 }).set).toContainEqual(
      expect.stringContaining("Source: IBGE"),
    );
  });

  it("rejects a question on a skill not asked for, or whose evidence the passage doesn't hold", () => {
    const set = writtenItemSet();
    const [first, second, third] = set.questions;

    const check = checkWrittenItemSet({
      language: "en",
      set: drawn({
        ...set,
        questions: [{ ...first!, skill: 3 }, { ...second!, evidence: "Visits doubled." }, third!],
      }),
      skillCount: 2,
    });

    expect(check).toStrictEqual({
      questions: [
        ["Tests skill 3, which isn't one of the 2 skills."],
        ["Its evidence isn't in the stimulus."],
        [],
      ],
      set: ["Has 1 askable questions, fewer than 2."],
    });
  });

  it("uses the labels a one-series plot actually shows as evidence", () => {
    const check = checkVisualEvidence(pressurePlotFixture(), [
      "Valley",
      "Control limit",
      "Time",
      "Pressure",
      "Pressure over time",
      "Scan A",
      "An unmarked peak",
    ]);

    expect(check).toStrictEqual({
      questions: [
        [],
        [],
        [],
        [],
        [],
        ["Its evidence isn't in the stimulus."],
        ["Its evidence isn't in the stimulus."],
      ],
      set: [],
    });
  });

  it("uses the labels a one-series category chart actually shows as evidence", () => {
    const check = checkVisualEvidence(CHART, [
      "2025",
      "Year",
      "Visits",
      "Library visits",
      "Main branch",
      "2025, Main branch",
    ]);

    expect(check).toStrictEqual({
      questions: [
        [],
        [],
        [],
        [],
        ["Its evidence isn't in the stimulus."],
        ["Its evidence isn't in the stimulus."],
      ],
      set: [],
    });
  });

  it("uses series names when both series appear in the legend", () => {
    const plot = pressurePlotFixture();
    const [firstChartSeries] = CHART.series;

    const twoSeriesPlot = {
      ...plot,
      series: [
        ...plot.series,
        { mark: "points" as const, name: "Scan B", points: [{ label: null, x: 10, y: 30 }] },
      ],
    };

    const twoSeriesChart = {
      ...CHART,
      series: [...CHART.series, { ...firstChartSeries!, name: "West branch" }],
    };

    expect(checkVisualEvidence(twoSeriesPlot, ["Scan A", "Scan B"])).toStrictEqual({
      questions: [[], []],
      set: [],
    });

    expect(
      checkVisualEvidence(twoSeriesChart, ["Main branch", "West branch", "2025, Main branch"]),
    ).toStrictEqual({ questions: [[], [], []], set: [] });
  });

  it("takes a map's legend label, a place, or a place with its value as evidence, and nothing else", () => {
    const map = brazilRegionsMapFixture();

    expect(
      checkVisualEvidence(map, ["Mais de 6%", "Nordeste", "Nordeste: 11,7%", "Norte 6.4%"]),
    ).toStrictEqual({ questions: [[], [], [], []], set: [] });

    expect(checkVisualEvidence(map, ["11,7%", "o Nordeste lidera"])).toMatchObject({
      questions: [["Its evidence isn't in the stimulus."], ["Its evidence isn't in the stimulus."]],
    });
  });

  it("takes an event's date, label or detail as a timeline's evidence, and nothing else", () => {
    const timeline = {
      events: [
        { date: "1984", detail: null, label: "Diretas Já" },
        { date: "1988", detail: "Promulgada em outubro.", label: "Nova Constituição" },
      ],
      kind: "timeline" as const,
      title: "Redemocratização",
    };

    expect(
      checkVisualEvidence(timeline, ["1984", "Nova Constituição", "Promulgada em outubro."]),
    ).toStrictEqual({ questions: [[], [], []], set: [] });

    expect(checkVisualEvidence(timeline, ["1985"])).toMatchObject({
      questions: [["Its evidence isn't in the stimulus."]],
    });
  });

  it("takes a place with its money value as the map shows it on a tap", () => {
    const shown = new Intl.NumberFormat("pt", {
      currency: "USD",
      maximumFractionDigits: 0,
      style: "currency",
    }).format(1250);

    const map = {
      baseMapId: "world" as const,
      classes: [
        {
          label: "Até US$ 1.000",
          regions: [{ id: "DE", name: "Alemanha", value: 900 }],
          upTo: 1000,
        },
        {
          label: "Mais de US$ 1.000",
          regions: [{ id: "FR", name: "França", value: 1250 }],
          upTo: null,
        },
      ],
      kind: "map" as const,
      scale: "ranges" as const,
      title: "Gasto por pessoa",
      unit: "USD",
    };

    expect(checkVisualEvidence(map, [`França ${shown}`, "Alemanha"])).toStrictEqual({
      questions: [[], []],
      set: [],
    });
  });

  it("repairs a set's map and sends back what only the writer can fix", () => {
    const map = brazilRegionsMapFixture();
    const [low, high] = map.classes;

    const shuffled = {
      ...map,
      classes: [high!, { ...low!, regions: low!.regions.toReversed() }].map((item, index) => ({
        ...item,
        upTo: index === 0 ? null : 6,
      })),
    };

    const repaired = repairWrittenItemSet({
      language: "pt",
      set: writtenItemSet({ kind: "chart", text: "", visual: shuffled }),
    });

    expect(repaired.visual).toStrictEqual(map);

    const partial = { ...map, classes: [low!, { ...high!, regions: high!.regions.slice(0, 1) }] };

    expect(checkVisualEvidence(partial, ["Nordeste", "Sul"]).set).toStrictEqual([
      expect.stringContaining("leaves out BR-N (North)"),
    ]);
  });

  it("keeps a set whose text runs long", () => {
    const text = `${writtenItemSet({}).text} ${"The town keeps its library open. ".repeat(80)}`;

    expect(
      checkWrittenItemSet({ language: "en", set: drawn(writtenItemSet({ text })), skillCount: 2 })
        .set,
    ).toStrictEqual([]);
  });

  it("rejects a stimulus too short to need, or a chart set without its chart", () => {
    expect(
      checkWrittenItemSet({
        language: "en",
        set: drawn(
          writtenItemSet({ text: "Visits rose by a third. Weekday visits stayed the same." }),
        ),
        skillCount: 2,
      }).set,
    ).toContain("The text has 10 words, fewer than 90.");

    expect(
      checkWrittenItemSet({
        language: "en",
        set: drawn(writtenItemSet({ kind: "chart" })),
        skillCount: 2,
      }).set,
    ).toContain("A chart set has no chart.");
  });
});
