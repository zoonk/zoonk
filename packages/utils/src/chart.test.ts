import { describe, expect, it } from "vitest";
import { formatLabel, isValidChartPayload } from "./chart";

describe(isValidChartPayload, () => {
  it("returns false when first element has no payload property", () => {
    expect(isValidChartPayload([{ value: 1 }])).toBe(false);
  });

  it("returns true for a valid chart payload", () => {
    const payload = [{ payload: { name: "A", value: 10 } }];

    expect(isValidChartPayload(payload)).toBe(true);
  });
});

describe(formatLabel, () => {
  it("formats UTC midnight date correctly (no timezone shift)", () => {
    const date = new Date("2026-03-01T00:00:00Z");
    const result = formatLabel(date, "month", "en");

    expect(result).toContain("Mar");
    expect(result).toContain("1");
  });
});
