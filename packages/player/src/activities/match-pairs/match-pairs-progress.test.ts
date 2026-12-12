import { describe, expect, it } from "vitest";
import { boardFromAnswer, matchAnswer } from "./match-pairs-progress";

const card = (id: string) => ({ id, text: id, why: null });

const columns = { left: [card("a"), card("b")], right: [card("b"), card("a")] };

describe(matchAnswer, () => {
  it("keeps repeated misses on one card distinct from a single correction", () => {
    const misses = [
      { left: 1, right: 1 },
      { left: 1, right: 1 },
    ];

    const answer = matchAnswer(columns, misses);

    expect(boardFromAnswer(columns, answer)).toStrictEqual({ misses, pairs: [1, 0] });
  });
});

describe(boardFromAnswer, () => {
  it("rebuilds the finished board, with each first wrong try as a miss", () => {
    expect(
      boardFromAnswer(columns, { kind: "assignment", pairs: { a: "a", b: "a" } }),
    ).toStrictEqual({ misses: [{ left: 1, right: 1 }], pairs: [1, 0] });
  });

  it("leaves out a first try at a card the activity no longer has", () => {
    expect(
      boardFromAnswer(columns, { kind: "assignment", pairs: { a: "a", b: "removed" } }),
    ).toStrictEqual({ misses: [], pairs: [1, 0] });
  });
});
