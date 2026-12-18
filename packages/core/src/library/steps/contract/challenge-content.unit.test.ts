import { challengeCaseFixture } from "@zoonk/testing/fixtures/challenge-contents";
import { describe, expect, it } from "vitest";
import { readLegacyChallenge } from "./challenge-content";
import { safeParseStepContent } from "./step-contract";

function storedInOldShape() {
  const content = challengeCaseFixture();

  return {
    ...content,
    deadline: "Today at 3 pm",
    meters: [{ goodWhen: "low", id: "risk", label: "Risk", start: 70 }],
    nodes: content.nodes.map((node) => ({
      ...node,
      choices: node.choices.map(({ note, ...choice }) => ({
        ...choice,
        effects: [{ change: 10, meter: "risk" }],
        notes: [
          { kind: "good", skill: "sample", text: "What went well." },
          { ...note, kind: "improve", skill: "sample" },
        ],
      })),
    })),
    skills: [{ id: "sample", name: "Sample size", practice: "Ask how many." }],
    variant: "work",
  };
}

describe(readLegacyChallenge, () => {
  it("reads a case stored in the old shape as today's, keeping the note to improve", () => {
    const parsed = safeParseStepContent("challenge", storedInOldShape());

    expect(parsed.success).toBe(true);
    expect(parsed.data).toStrictEqual(challengeCaseFixture());
  });
});
