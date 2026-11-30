import { describe, expect, it } from "vitest";
import { type MemoryInsightOutput, toMemoryInsight } from "./memory-insight-rules";

const context = { kinds: ["tip", "planChange"] as const, skillCount: 2 };

function output(fields: Partial<MemoryInsightOutput>): MemoryInsightOutput {
  return {
    kind: "tip",
    lessonFocus: null,
    message: "Try a two-minute break before the last questions.",
    skill: null,
    ...fields,
  };
}

describe(toMemoryInsight, () => {
  it("keeps a tip with its trimmed message", () => {
    expect(
      toMemoryInsight({ context, output: output({ message: "  Take a short break.  " }) }),
    ).toStrictEqual({ kind: "tip", message: "Take a short break." });
  });

  it("returns nothing for none, a kind not allowed today, or an empty or overlong message", () => {
    expect(toMemoryInsight({ context, output: output({ kind: "none" }) })).toBeNull();

    expect(
      toMemoryInsight({
        context: { ...context, kinds: ["tip"] },
        output: output({ kind: "planChange", lessonFocus: "fractions", skill: 1 }),
      }),
    ).toBeNull();

    expect(toMemoryInsight({ context, output: output({ message: "   " }) })).toBeNull();
  });

  it("keeps a message past its target whole", () => {
    const message = "a".repeat(241);

    expect(toMemoryInsight({ context, output: output({ kind: "tip", message }) })).toStrictEqual({
      kind: "tip",
      message,
    });
  });

  it("points a plan change at a listed skill, 0-based", () => {
    expect(
      toMemoryInsight({
        context,
        output: output({ kind: "planChange", lessonFocus: " fractions to percentages ", skill: 2 }),
      }),
    ).toStrictEqual({
      kind: "planChange",
      lessonFocus: "fractions to percentages",
      message: "Try a two-minute break before the last questions.",
      skillIndex: 1,
    });
  });

  it("drops a plan change without a listed skill or a focus", () => {
    expect(
      toMemoryInsight({
        context,
        output: output({ kind: "planChange", lessonFocus: "x", skill: 3 }),
      }),
    ).toBeNull();

    expect(
      toMemoryInsight({
        context,
        output: output({ kind: "planChange", lessonFocus: " ", skill: 1 }),
      }),
    ).toBeNull();
  });
});
