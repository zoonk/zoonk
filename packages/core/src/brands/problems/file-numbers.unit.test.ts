import { describe, expect, it } from "vitest";
import { shortenTable, toTableLines } from "./_utils/file-table";
import { toCheckedChart, toCheckedFileLine } from "./file-numbers";

const csv = 'Hour,Visitors,Note\n8 am,900,"quiet, as usual"\n9 am,"12,600",sale\n10 am,8200,\n';
const file = toTableLines(csv).join("\n");
const id = "0190f0a0-0000-7000-8000-000000000001";

const chart = {
  categoryLabel: "Hour",
  chart: "bar" as const,
  points: [
    { label: "8 am", value: "900" },
    { label: "9 am", value: "12,600" },
    { label: "10 am", value: "8200" },
  ],
  screen: 1,
  title: "Visitors by hour",
  unit: null,
  valueLabel: "Visitors",
};

function withPoint(point: { label: string; value: string }) {
  return { ...chart, points: [...chart.points.slice(0, 2), point] };
}

describe(toCheckedChart, () => {
  it("draws the numbers the file has", () => {
    const drawn = toCheckedChart({ chart, file: { id, text: file } });

    expect(drawn).toMatchObject({
      categories: ["8 am", "9 am", "10 am"],
      fileId: id,
      series: [{ name: "Visitors", values: [900, 12_600, 8200] }],
      source: null,
    });
  });

  it.each([[["12,600", "3.5", "0.125"]], [["12.600", "3,5", "0,125"]]])(
    "reads %s however the file groups its digits",
    (values) => {
      const points = values.map((value, index) => ({ label: `Day ${index}`, value }));
      const lines = points.map(({ label, value }) => `${label} | ${value}`).join("\n");
      const drawn = toCheckedChart({ chart: { ...chart, points }, file: { id, text: lines } });

      expect(drawn?.series[0]?.values).toStrictEqual([12_600, 3.5, 0.125]);
    },
  );

  it.each([
    ["a number the file doesn't have", { label: "10 am", value: "8300" }],
    ["another row's number", { label: "10 am", value: "900" }],
    ["a label the file doesn't have", { label: "11 am", value: "8200" }],
    ["the label's own number as its value", { label: "10 am", value: "10" }],
    ["the same label twice", { label: "9 am", value: "12,600" }],
  ])("draws nothing with %s", (_, point) => {
    expect(toCheckedChart({ chart: withPoint(point), file: { id, text: file } })).toBeNull();
  });
});

describe(toCheckedFileLine, () => {
  it("keeps a line whose numbers are the file's and drops one that isn't", () => {
    expect(
      toCheckedFileLine({ file, line: "Visits jump from 900 to 12600 at 9 am" }),
    ).not.toBeNull();

    expect(toCheckedFileLine({ file, line: "Visits grow 14 times at 9 am" })).toBeNull();
    expect(toCheckedFileLine({ file: null, line: "The ring looks worn" })).toBeNull();
  });
});

describe(shortenTable, () => {
  it("keeps the peak of a table too long to send", () => {
    const rows = Array.from(
      { length: 5000 },
      (_, index) => `${index},${index === 3333 ? 99_999 : 7}`,
    );

    const text = shortenTable({ maxCharacters: 4000, text: ["minute,visits", ...rows].join("\n") });

    expect(text.length).toBeLessThanOrEqual(4000);
    expect(text).toContain("3333 | 99999");
    expect(text).toContain("minute | visits");
  });

  it.each([
    ["1.234.567,80", "987,65"],
    ["2", "0,125"],
  ])("keeps the highest value, %s, among decimals like %s", (highest, usual) => {
    const rows = Array.from(
      { length: 5000 },
      (_, index) => `Loja ${index};${index === 3333 ? highest : usual}`,
    );

    const text = shortenTable({ maxCharacters: 4000, text: ["loja;vendas", ...rows].join("\n") });

    expect(text).toContain(`Loja 3333 | ${highest}`);
  });
});
