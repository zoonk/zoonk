import { describe, expect, it } from "vitest";
import { readMockPace, timeOnQuestionMs } from "./mock-pace";

const MINUTE = 60_000;
const pace = { essaySeconds: 0, questionSeconds: 200 };

function read(minutes: number, answered: number, previous: "onPace" | "speedUp" | null = null) {
  return readMockPace({
    answered,
    answeredQuestions: answered,
    elapsedMs: minutes * MINUTE,
    essayMs: [],
    leftMs: (150 - minutes) * MINUTE,
    pace,
    previous,
    total: 45,
  });
}

describe(readMockPace, () => {
  it("says nothing before two questions' time has passed", () => {
    expect(read(6, 0)).toBeNull();
  });

  it("is on pace while the answers keep up with the clock", () => {
    expect(read(60, 18)).toStrictEqual({ mark: 18 / 45, verdict: "onPace" });
    expect(read(60, 17)?.verdict).toBe("onPace");
  });

  it("asks to speed up two questions behind, and holds it until within one", () => {
    expect(read(60, 16)?.verdict).toBe("speedUp");
    expect(read(59, 16)?.verdict).toBe("onPace");
    expect(read(59, 16, "speedUp")?.verdict).toBe("speedUp");
    expect(read(60, 17, "speedUp")?.verdict).toBe("onPace");
  });

  it("puts the mark where an even pace would be, ahead of a slow bar", () => {
    expect(read(60, 12)).toStrictEqual({ mark: 18 / 45, verdict: "speedUp" });
  });

  it("warns in the last minutes even when fewer than two questions behind", () => {
    expect(read(149, 44)?.verdict).toBe("speedUp");
  });

  it("credits an essay by the time spent on it, up to its share", () => {
    const essay = {
      answered: 1,
      answeredQuestions: 0,
      elapsedMs: 30 * MINUTE,
      leftMs: 300 * MINUTE,
      pace: { essaySeconds: 3600, questionSeconds: 180 },
      previous: null,
      total: 91,
    };

    const overran = { ...essay, elapsedMs: 90 * MINUTE, essayMs: [90 * MINUTE] };

    expect(readMockPace({ ...essay, essayMs: [30 * MINUTE] })?.verdict).toBe("onPace");
    expect(readMockPace({ ...essay, essayMs: [1000] })?.verdict).toBe("speedUp");
    expect(readMockPace(overran)?.verdict).toBe("speedUp");
  });

  it("counts the minutes of an essay still on screen", () => {
    const shown = { at: 0, itemId: "essay" };
    const writing = timeOnQuestionMs({ durationMs: 0, itemId: "essay", now: 30 * MINUTE, shown });

    const other = timeOnQuestionMs({ durationMs: 5000, itemId: "other", now: 30 * MINUTE, shown });

    expect(writing).toBe(30 * MINUTE);
    expect(other).toBe(5000);

    expect(
      readMockPace({
        answered: 1,
        answeredQuestions: 0,
        elapsedMs: 30 * MINUTE,
        essayMs: [writing],
        leftMs: 300 * MINUTE,
        pace: { essaySeconds: 3600, questionSeconds: 180 },
        previous: null,
        total: 91,
      })?.verdict,
    ).toBe("onPace");
  });

  it("says nothing once every question is answered", () => {
    expect(read(100, 45)).toBeNull();
  });
});
