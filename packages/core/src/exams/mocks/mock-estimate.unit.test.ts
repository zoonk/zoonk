import { describe, expect, it } from "vitest";
import { estimateMockMinutes } from "./mock-estimate";

const ENEM_DAY = { minutes: 330, pace: 2, questions: 90, sections: [{ questions: 90 }] };

describe(estimateMockMinutes, () => {
  it("gives the time limit when a section asks no questions, as a speaking task", () => {
    const sections = [{ questions: 90 }, { questions: 0 }];

    expect(estimateMockMinutes({ ...ENEM_DAY, sections, written: [] })).toBe(330);
  });
});
