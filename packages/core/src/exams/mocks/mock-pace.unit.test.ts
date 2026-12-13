import { describe, expect, it } from "vitest";
import { getSectionPace } from "./mock-pace";

const startedAt = new Date("2026-12-09T12:00:00.000Z");

describe(getSectionPace, () => {
  it("shares the clock evenly between the questions", () => {
    expect(getSectionPace({ essays: 0, minutes: 150, questions: 45, startedAt })).toStrictEqual({
      essaySeconds: 0,
      questionSeconds: 200,
      startedAt: "2026-12-09T12:00:00.000Z",
    });
  });

  it("keeps an hour for an essay that shares the clock, and the rest for the questions", () => {
    expect(getSectionPace({ essays: 1, minutes: 330, questions: 90, startedAt })).toMatchObject({
      essaySeconds: 3600,
      questionSeconds: 180,
    });
  });

  it("never gives the essays more than half of a short clock", () => {
    expect(getSectionPace({ essays: 2, minutes: 60, questions: 10, startedAt })).toMatchObject({
      essaySeconds: 900,
      questionSeconds: 180,
    });
  });

  it("has no pace where something else sets it or nothing is asked", () => {
    const section = { essays: 0, minutes: 30, questions: 10, startedAt };

    expect(getSectionPace({ ...section, kind: "listening" })).toBeNull();
    expect(getSectionPace({ ...section, itemSeconds: 90 })).toBeNull();
    expect(getSectionPace({ ...section, essays: 1, questions: 0 })).toBeNull();
  });
});
