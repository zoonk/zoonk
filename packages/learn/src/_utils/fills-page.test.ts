import { describe, expect, it } from "vitest";
import { isLongReading } from "./fills-page";

describe(isLongReading, () => {
  it("counts a tall table with few characters", () => {
    const rows = Array.from({ length: 6 }, (_, index) => `| ${index + 1} | ${index * 10} |`);
    const table = ["| Month | Rain |", "| --- | --- |", ...rows].join("\n");

    expect(table.length).toBeLessThan(400);
    expect(isLongReading(table, "Which month had the most rain?")).toBe(true);
    expect(isLongReading("| A | B |\n| --- | --- |\n| 1 | 2 |", "Which is more?")).toBe(false);
  });
});
