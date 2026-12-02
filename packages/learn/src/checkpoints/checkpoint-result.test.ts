import { describe, expect, it } from "vitest";
import { getEarnedBrainPower } from "./checkpoint-result";

describe(getEarnedBrainPower, () => {
  const completion = { brainPower: 50, fullMeal: { bonus: 20, paid: true } };

  it("leaves out the missions' bonus the duel paid", () => {
    expect(getEarnedBrainPower({ completion, prize: 30, won: true })).toBe(30);
  });

  it("shows a reopened win's prize and a reopened loss's nothing", () => {
    expect(getEarnedBrainPower({ completion: null, prize: 30, won: true })).toBe(30);
    expect(getEarnedBrainPower({ completion: null, prize: 30, won: false })).toBe(0);
  });
});
