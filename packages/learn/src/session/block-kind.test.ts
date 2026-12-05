import { describe, expect, it } from "vitest";
import { isAlreadyFixed } from "./block-kind";
import { type StudyBlock } from "./session-types";

function mistakesRow(questions: number, status: StudyBlock["status"]) {
  return { questions, screen: "mistakesPractice" as const, status };
}

describe(isAlreadyFixed, () => {
  it("says a mistakes row still to open is already fixed once nothing is left to answer", () => {
    expect(isAlreadyFixed(mistakesRow(0, "pending"))).toBe(true);
    expect(isAlreadyFixed(mistakesRow(0, "active"))).toBe(true);
    expect(isAlreadyFixed(mistakesRow(2, "pending"))).toBe(false);
  });

  it("leaves a finished row and other blocks as they are", () => {
    expect(isAlreadyFixed(mistakesRow(0, "completed"))).toBe(false);
    expect(isAlreadyFixed({ questions: 0, screen: "session", status: "pending" })).toBe(false);
  });
});
