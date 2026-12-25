import { describe, expect, it } from "vitest";
import { generatedMultipleChoice } from "./_test-utils/generated-items";
import { findKeyMismatch } from "./key-mismatch";

const STATEMENT = {
  context: null,
  difficulty: "medium",
  format: "trueFalse",
  image: null,
  isTrue: true,
  misconception: null,
  reason: "Art. 5º, III.",
  statement: "Ninguém será submetido a tratamento desumano e degradante.",
  visual: null,
} as const;

describe(findKeyMismatch, () => {
  it("drops an item when the solver finds no right option", () => {
    expect(
      findKeyMismatch({
        item: generatedMultipleChoice(),
        solution: { format: "multipleChoice", picks: [], work: "10 ÷ 2 = 5, not listed" },
      }),
    ).toBe("The solver found no right option: 10 ÷ 2 = 5, not listed");
  });

  it("keeps an item whose keyed option the solver picks", () => {
    expect(
      findKeyMismatch({
        item: generatedMultipleChoice(),
        solution: { format: "multipleChoice", picks: [0], work: "10 ÷ 2 = 5" },
      }),
    ).toBeNull();
  });

  it("names both options when the solver picks another one", () => {
    expect(
      findKeyMismatch({
        item: generatedMultipleChoice(),
        solution: { format: "multipleChoice", picks: [1, 0], work: "Both." },
      }),
    ).toBe('Keyed "5", but the solver picked "20", "5": Both.');
  });

  it.each([
    { isTrue: true, reason: null },
    { isTrue: false, reason: "Keyed true, but the solver judged it false: Narrower." },
    { isTrue: null, reason: "The solver couldn't judge the statement: Narrower." },
  ])("compares a statement judged $isTrue with its key", ({ isTrue, reason }) => {
    expect(
      findKeyMismatch({
        item: STATEMENT,
        solution: { format: "trueFalse", isTrue, work: "Narrower." },
      }),
    ).toBe(reason);
  });

  it("drops an item the solver skipped", () => {
    expect(findKeyMismatch({ item: STATEMENT, solution: null })).toBe("The solver gave no answer.");
  });
});
