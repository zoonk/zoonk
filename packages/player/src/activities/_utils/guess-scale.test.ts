import { describe, expect, it } from "vitest";
import { SCALE_POSITIONS, compareGuess, roundGuess, valueAtPosition } from "./guess-scale";

const log = { max: 3650, min: 1, scale: "log" } as const;

describe(valueAtPosition, () => {
  it("spreads a log scale evenly across powers of ten", () => {
    expect(valueAtPosition(log, 0)).toBe(1);
    expect(valueAtPosition(log, SCALE_POSITIONS)).toBeCloseTo(3650);
    expect(valueAtPosition({ ...log, max: 100 }, SCALE_POSITIONS / 2)).toBeCloseTo(10);
  });
});

describe(roundGuess, () => {
  it("keeps two significant digits", () => {
    expect(roundGuess(2871.3)).toBe(2900);
    expect(roundGuess(0.03471)).toBe(0.035);
    expect(roundGuess(0)).toBe(0);
  });
});

describe(compareGuess, () => {
  it("says how many times too big or too small a guess is", () => {
    expect(compareGuess({ actual: 11.57, guess: 92, isCorrect: false })).toStrictEqual({
      kind: "tooBig",
      times: 8,
    });

    expect(compareGuess({ actual: 11.57, guess: 2, isCorrect: false })).toStrictEqual({
      kind: "tooSmall",
      times: 5.8,
    });
  });

  it("calls only a guess accepted by grading close", () => {
    expect(compareGuess({ actual: 11.57, guess: 15, isCorrect: true })).toStrictEqual({
      kind: "close",
    });

    expect(compareGuess({ actual: 11.57, guess: 15, isCorrect: false })).toStrictEqual({
      difference: 15 - 11.6,
      kind: "off",
    });
  });
});
