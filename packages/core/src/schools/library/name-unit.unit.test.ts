import { describe, expect, it } from "vitest";
import { nameUnit } from "./name-unit";

describe("a topic's unit", () => {
  it("takes the nearest name a teacher would say, past a standard's own sentence", () => {
    expect(
      nameUnit([
        "Use ratio and rate reasoning to solve real-world and mathematical problems.",
        "Understand ratio concepts and use ratio reasoning to solve problems.",
        "Ratios & Proportional Relationships",
        "Grade 6",
      ]),
    ).toBe("Ratios & Proportional Relationships");
  });

  it("keeps what comes before the sentence that explains it", () => {
    expect(
      nameUnit(["Proportionality. The student applies process standards to develop an idea."]),
    ).toBe("Proportionality");
  });

  it("has no name where a curriculum has none to give", () => {
    expect(nameUnit([])).toBeNull();

    expect(
      nameUnit(["Understand that numbers in a row can each stand for something else."]),
    ).toBeNull();
  });
});
