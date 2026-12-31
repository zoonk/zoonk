import { describe, expect, it } from "vitest";
import { findPlace } from "../places/find-place";
import { guessGrade } from "./guess-grade";

describe("a class's grade, from its name", () => {
  it.each([
    ["US", "7B", "7"],
    ["US", "7-B", "7"],
    ["US", "12 A", "12"],
    ["US", "Grade 4 Red", "4"],
    ["US", "Kindergarten Sun", "K"],
    ["BR", "6º A", "6"],
    ["BR", "6º ano B", "6"],
    ["BR", "3ª série A", "EM3"],
    ["GB-ENG", "Reception Oak", "R"],
    ["GB-ENG", "Year 3 Elm", "3"],
  ])("in %s, %j is grade %s", (code, name, key) => {
    const grades = findPlace({ code }).stages.flatMap((stage) => stage.grades);

    expect(guessGrade({ grades, name })).toBe(key);
  });

  // Filled in from a number that isn't a grade, a class would be given somebody else's lessons.
  it.each(["Period 3 Algebra", "Calculus 1", "Room 5", "Oak", "", "45B"])(
    "leaves %j for its teacher to say",
    (name) => {
      const grades = findPlace({ code: "US" }).stages.flatMap((stage) => stage.grades);

      expect(guessGrade({ grades, name })).toBeNull();
    },
  );
});
