import { describe, expect, it } from "vitest";
import { withOwnNumbers } from "./own-numbers";

const sourceId = "0190f0a0-0000-7000-8000-000000000001";

const page = {
  page: 2,
  ref: "S1:2",
  sourceHash: "hash",
  sourceId,
  text: "Quiz results\nWeek 1\n62\nWeek 2\n71,5\nWeek 3\n80",
  title: "My notes",
  unit: "page" as const,
};

function chart(values: number[]) {
  return {
    text: "Your scores went up.",
    title: "Three weeks",
    visual: {
      axisStart: null,
      categories: ["Week 1", "Week 2", "Week 3"],
      categoryLabel: "Week",
      chart: "bar" as const,
      drawnFrom: null,
      kind: "chart" as const,
      series: [{ name: "Score", values }],
      source: null,
      sourceUrl: null,
      title: "Quiz results",
      unit: null,
      valueLabel: "Score",
    },
  };
}

describe(withOwnNumbers, () => {
  it("names the file a chart in someone's own lesson was read from, and leaves a made-up one", () => {
    expect(withOwnNumbers({ content: chart([62, 71.5, 80]), pages: [page] })).toMatchObject({
      visual: { fileId: sourceId },
    });

    const madeUp = chart([62, 71.5, 90]);

    expect(withOwnNumbers({ content: madeUp, pages: [page] })).toStrictEqual(madeUp);
  });

  it("stops calling an activity's numbers an example when they're the learner's", () => {
    const fields = { points: [{ y: 62 }, { y: 71.5 }, { y: 80 }] };
    const content = { data: { isExample: true }, fields, prompt: "Read your scores." };

    expect(withOwnNumbers({ content, pages: [page] })).not.toHaveProperty("data");
    expect(withOwnNumbers({ content, pages: [] })).toStrictEqual(content);
  });
});
