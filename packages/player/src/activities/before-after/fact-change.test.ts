import { describe, expect, it } from "vitest";
import { describeChange } from "./fact-change";

describe(describeChange, () => {
  it("says big changes in times and small ones in percent", () => {
    expect(describeChange(1.5 / 12.5)).toStrictEqual({ kind: "less", times: 8.3 });
    expect(describeChange(3)).toStrictEqual({ kind: "more", times: 3 });
    expect(describeChange(1.15)).toStrictEqual({ kind: "percent", percent: 15 });
    expect(describeChange(0.8)).toStrictEqual({ kind: "percent", percent: -20 });
    expect(describeChange(1)).toStrictEqual({ kind: "same" });
  });
});
