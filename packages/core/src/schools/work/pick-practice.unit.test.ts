import { describe, expect, it } from "vitest";
import { type PracticeCandidate } from "../../library/items/practice-bank";
import { pickPractice } from "./pick-practice";

function item(id: string, over: Partial<PracticeCandidate> = {}): PracticeCandidate {
  return { difficulty: 0, format: "multipleChoice", id, skillId: "ratios", stage: null, ...over };
}

const NOBODY = new Set<string>();

describe(pickPractice, () => {
  it("warms up with what comes before, then goes from easy to hard", () => {
    const candidates = [
      item("hard", { difficulty: 1 }),
      item("easy", { difficulty: -1 }),
      item("before-1", { skillId: "fractions" }),
      item("before-2", { skillId: "fractions" }),
      item("before-3", { skillId: "fractions" }),
    ];

    expect(pickPractice({ answeredItemIds: NOBODY, candidates, skillId: "ratios" })).toStrictEqual([
      "before-1",
      "before-2",
      "easy",
      "hard",
    ]);
  });

  it("asks what they've answered only when there's nothing new", () => {
    const candidates = [item("seen", { difficulty: -1 }), item("new", { difficulty: 1 })];

    expect(
      pickPractice({ answeredItemIds: new Set(["seen"]), candidates, skillId: "ratios" }),
    ).toStrictEqual(["new", "seen"]);
  });

  it("is short, and never asks the same kind over and over when it can change", () => {
    const candidates = [
      ...Array.from({ length: 10 }, (_, index) => item(`choice-${index}`)),
      item("number", { format: "numeric" }),
    ];

    const picked = pickPractice({ answeredItemIds: NOBODY, candidates, skillId: "ratios" });

    expect(picked).toHaveLength(8);
    expect(picked.indexOf("number")).toBeLessThan(2);
  });

  it("gives nothing when the skill itself has no question", () => {
    const candidates = [item("before", { skillId: "fractions" })];

    expect(pickPractice({ answeredItemIds: NOBODY, candidates, skillId: "ratios" })).toStrictEqual(
      [],
    );
  });
});
