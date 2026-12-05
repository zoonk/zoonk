import { describe, expect, it } from "vitest";
import { getWeekGridTargetIndex } from "./week-grid-keyboard";

const totalPoints = 23;

describe(getWeekGridTargetIndex, () => {
  it("moves a week up and down, and stays where there is no week to go to", () => {
    expect(getWeekGridTargetIndex({ currentIndex: 9, key: "ArrowUp", totalPoints })).toBe(2);
    expect(getWeekGridTargetIndex({ currentIndex: 2, key: "ArrowUp", totalPoints })).toBe(2);
    expect(getWeekGridTargetIndex({ currentIndex: 9, key: "ArrowDown", totalPoints })).toBe(16);
    expect(getWeekGridTargetIndex({ currentIndex: 16, key: "ArrowDown", totalPoints })).toBe(16);
  });

  it("moves a day left and right across weeks", () => {
    expect(getWeekGridTargetIndex({ currentIndex: 7, key: "ArrowLeft", totalPoints })).toBe(6);
    expect(getWeekGridTargetIndex({ currentIndex: 22, key: "ArrowRight", totalPoints })).toBe(22);
  });
});
