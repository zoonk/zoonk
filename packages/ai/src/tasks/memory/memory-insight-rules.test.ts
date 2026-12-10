import { describe, expect, it } from "vitest";
import { type MemoryInsightOutput, toMemoryInsight } from "./memory-insight-rules";

function output(fields: Partial<MemoryInsightOutput>): MemoryInsightOutput {
  return { kind: "tip", message: "Try a two-minute break before the last questions.", ...fields };
}

describe(toMemoryInsight, () => {
  it("keeps a tip with its trimmed message", () => {
    expect(toMemoryInsight(output({ message: "  Take a short break.  " }))).toStrictEqual({
      kind: "tip",
      message: "Take a short break.",
    });
  });

  it("returns nothing for none or an empty message", () => {
    expect(toMemoryInsight(output({ kind: "none" }))).toBeNull();
    expect(toMemoryInsight(output({ message: "   " }))).toBeNull();
  });
});
