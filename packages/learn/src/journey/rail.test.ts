import { describe, expect, it } from "vitest";
import { getChapterRail } from "./rail";

function railsOf(states: ("current" | "done" | "upcoming")[], phaseRail: "place" | "walked") {
  const chapters = states.map((state) => ({ state }));
  return chapters.map((_, index) => getChapterRail({ chapters, index, phaseRail }));
}

describe(getChapterRail, () => {
  it("draws the line walked up to the current chapter, even past one finished out of order", () => {
    expect(railsOf(["done", "current", "done", "upcoming"], "place")).toStrictEqual([
      "walked",
      "place",
      "ahead",
      "ahead",
    ]);
  });

  it("draws every chapter walked once only the phase's challenge is left", () => {
    expect(railsOf(["done", "done"], "place")).toStrictEqual(["walked", "walked"]);
  });
});
