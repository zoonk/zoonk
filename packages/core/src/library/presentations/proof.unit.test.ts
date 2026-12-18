import { describe, expect, it } from "vitest";
import { proveForm, proveWorldTake, worldCase } from "./proof";

const text = "The robot moves 2 m east and 5 m north.";

function chart(values: number[]) {
  const content = JSON.stringify({
    axisStart: null,
    categories: ["East", "North"],
    categoryLabel: "Direction",
    chart: "bar",
    kind: "chart",
    series: [{ name: "Distance", values }],
    title: "Distance",
    unit: "m",
    valueLabel: "Distance",
  });

  return proveForm({ basis: text, content, form: "chart", text });
}

describe("a different view of the same case", () => {
  it("fills each quantity from the case in order and rejects changes to the scale, sign or slot identity", () => {
    const line = "A football player runs {0} m east and {1} m north.";

    expect(worldCase(text).text).toBe("The robot moves {0} m east and {1} m north.");

    expect(proveWorldTake({ line, scale: 1, text })).toBe(
      "A football player runs 2 m east and 5 m north.",
    );

    expect(proveWorldTake({ line, scale: 10, text })).toBeNull();

    for (const bad of [
      "{0} m north and {1} m east",
      "{0} m east and {1} miles north",
      "{0} m east minus {1} m north",
      "{1} east and {0} north",
      "{0} east and {0} north",
      "{0} east and 8 north",
      "-{0} east and {1} north",
      "{0}{1}",
      "{0} east and {1} north in 7 seconds",
    ]) {
      expect(proveWorldTake({ line: bad, scale: 1, text })).toBeNull();
    }
  });

  it("draws perpendicular distances at the same scale from the quoted quantities", () => {
    const horizontal = { direction: "right", quote: "2 m east" };
    const vertical = { direction: "up", quote: "5 m north" };

    const prove = (quote: string) =>
      proveForm({
        basis: text,
        content: JSON.stringify({ alt: "A route", horizontal: { ...horizontal, quote }, vertical }),
        form: "diagram",
        text,
      });

    const drawing = prove(horizontal.quote);

    if (drawing?.form !== "diagram") {
      throw new Error("Missing diagram");
    }

    expect(drawing.shapes.items[2]).toMatchObject({
      kind: "line",
      x: "69",
      x2: "121",
      y: "165",
      y2: "35",
    });

    expect(prove("3 m east")).toBeNull();
    expect(prove("2 m west")).toBeNull();
  });

  it("checks each bar against the case without treating adjacent values as a decimal", () => {
    expect(chart([2, 5])).toMatchObject({ form: "chart" });
    expect(chart([2, 7])).toBeNull();
  });

  it("keeps invented measurements, unsupported quotes and off-canvas drawings out of shared forms", () => {
    const table = { headings: ["East", "North"], rows: [["2 m", "5 m"]] };
    const input = { basis: text, content: JSON.stringify(table), form: "table" as const, text };

    expect(proveForm(input)).toStrictEqual({ form: "table", table });
    expect(proveForm({ ...input, basis: "A different case" })).toBeNull();
    expect(proveForm({ ...input, content: input.content.replace("5 m", "9 m") })).toBeNull();

    const shapes = { alt: text, items: [{ kind: "line", x: "20", x2: "90", y: "190", y2: "15" }] };

    expect(proveForm({ ...input, content: JSON.stringify(shapes), form: "diagram" })).toMatchObject(
      { shapes },
    );

    shapes.items[0]!.x2 = "500";

    expect(proveForm({ ...input, content: JSON.stringify(shapes), form: "diagram" })).toBeNull();
  });
});
