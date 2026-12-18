import { describe, expect, it } from "vitest";
import { pickScreenKind } from "./learned-kind";

describe("a screen kind's suggestion", () => {
  it("needs 10 people and a fifth of the questions", () => {
    const counts = [
      { kind: "define", questions: 2 },
      { kind: "why", questions: 8 },
    ];

    expect(pickScreenKind({ counts, people: 9 })).toBeNull();
    expect(pickScreenKind({ counts, people: 10 })).toBe("why");
    expect(pickScreenKind({ counts: [{ kind: "other", questions: 9 }], people: 12 })).toBeNull();
  });
});
