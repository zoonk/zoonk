import { describe, expect, it } from "vitest";
import { readMockPace } from "./mock-pace";

const startedAt = "2026-12-09T12:00:00.000Z";
const pace = { essaySeconds: 0, questionSeconds: 200, startedAt };
const total = { essays: 0, questions: 45 };
const minutesIn = (minutes: number) => new Date(startedAt).getTime() + minutes * 60_000;

function read(minutes: number, answered: number, previous: "onPace" | "speedUp" | null = null) {
  return readMockPace({
    answered: { essays: 0, questions: answered },
    now: minutesIn(minutes),
    pace,
    previous,
    total,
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

  it("counts an answered essay as its share of the clock", () => {
    const mixed = {
      answered: { essays: 1, questions: 0 },
      now: minutesIn(60),
      pace: { essaySeconds: 3600, questionSeconds: 180, startedAt },
      previous: null,
      total: { essays: 1, questions: 90 },
    };

    const blank = { ...mixed, answered: { essays: 0, questions: 0 } };

    expect(readMockPace(mixed)).toStrictEqual({ mark: 1 / 91, verdict: "onPace" });
    expect(readMockPace(blank)?.verdict).toBe("speedUp");
  });

  it("says nothing once every question is answered", () => {
    expect(read(100, 45)).toBeNull();
  });
});
