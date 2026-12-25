import { describe, expect, it } from "vitest";
import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";
import { getPlanExamDays } from "./plan-exam-days";

const citation = { passage: "", sourceId: "notice" };

function day(date: string, kind: "exam" | "registrationEnd") {
  return { citation, date, kind, label: "MCAT", startTime: null };
}

function edition(oneDatePerCandidate: boolean) {
  return {
    ...EMPTY_BLUEPRINT_CONTENT.edition,
    dates: [
      day("2027-01-05", "registrationEnd"),
      day("2027-01-15", "exam"),
      day("2027-01-06", "registrationEnd"),
      day("2027-01-16", "exam"),
      day("2027-01-11", "registrationEnd"),
      day("2027-01-21", "exam"),
      day("2027-01-19", "registrationEnd"),
      day("2027-01-29", "exam"),
      day("2027-02-02", "registrationEnd"),
      day("2027-02-12", "exam"),
    ],
    oneDatePerCandidate,
    year: 2027,
  };
}

describe(getPlanExamDays, () => {
  it("offers the next open test dates of an exam a candidate sits on one date", () => {
    const found = getPlanExamDays({
      blueprint: { edition: edition(true), structure: {} },
      details: {},
      goalDate: null,
      today: "2027-01-06",
    });

    expect(found.days.map((examDay) => examDay.date)).toStrictEqual(["2027-01-16"]);
    expect(found.choices).toStrictEqual(["2027-01-16", "2027-01-21", "2027-01-29"]);
  });

  it("offers nothing to pick when every date belongs to one sitting", () => {
    const found = getPlanExamDays({
      blueprint: { edition: edition(false), structure: {} },
      details: {},
      goalDate: null,
      today: "2026-12-01",
    });

    expect(found.choices).toStrictEqual([]);
    expect(found.days).toHaveLength(5);
  });
});
