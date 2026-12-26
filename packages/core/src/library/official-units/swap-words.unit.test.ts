import { describe, expect, it } from "vitest";
import { type DraftedClass } from "./class-draft";
import { withoutHeard } from "./class-texts";
import { type PlanFinding } from "./school-unit-contract";
import { swapWords } from "./swap-words";

const draft = {
  models: ["writer"],
  plan: { steps: [{ do: "Fold the strip in 3.", watch: "Everyone is thinking." }] },
  questions: { check: [{ question: "Fold the strip in 3. What is each part?" }] },
} as unknown as DraftedClass;

function toFinding(swap: PlanFinding["swap"]): PlanFinding {
  return { piece: "plan", problem: "Nobody can see it", reviewer: "teacher", stops: true, swap };
}

describe(swapWords, () => {
  it("changes only the words the reader quoted", () => {
    const { draft: swapped, left } = swapWords({
      draft,
      findings: [toFinding({ from: "Everyone is thinking.", to: "Three equal parts." })],
      keeps: () => true,
    });

    expect(left).toStrictEqual([]);

    expect(swapped).toStrictEqual({
      ...draft,
      plan: { steps: [{ do: "Fold the strip in 3.", watch: "Three equal parts." }] },
    });
  });

  it("leaves the writer what isn't there once, word for word", () => {
    const findings = [
      toFinding({ from: "Fold the strip in 3.", to: "Fold the strip in 4." }),
      toFinding({ from: "Fold this strip", to: "Fold the strip" }),
      toFinding(null),
    ];

    expect(swapWords({ draft, findings, keeps: () => true })).toStrictEqual({
      draft,
      left: findings,
    });
  });

  it("keeps the old words when the new ones break a rule", () => {
    const findings = [toFinding({ from: "Everyone is thinking.", to: "Three equal parts." })];

    expect(swapWords({ draft, findings, keeps: () => false })).toStrictEqual({
      draft,
      left: findings,
    });
  });
});

describe(withoutHeard, () => {
  it("takes out who we said was speaking, which a reader copies into its own words", () => {
    expect(withoutHeard("The teacher asks: How far in 1 second?")).toBe("How far in 1 second?");
    expect(withoutHeard("How far in 1 second?")).toBe("How far in 1 second?");
  });
});
