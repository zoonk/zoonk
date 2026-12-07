import { describe, expect, it } from "vitest";
import { type ExamDate, type ExamEdition } from "./blueprint-contract";
import { carryLookups } from "./blueprint-lookups";

function exam(date: string, sourceId: string): ExamDate {
  return {
    citation: { passage: "", sourceId },
    date,
    kind: "exam",
    label: "Exam",
    startTime: null,
  };
}

const READ: ExamEdition = {
  check: null,
  citations: [],
  dates: [],
  noticeUrl: null,
  questionCount: null,
  sourceHash: "hash-1",
  sourceIds: ["notice"],
  timeZone: null,
  year: 2027,
};

const LOOKED_UP: ExamEdition = {
  ...READ,
  dates: [exam("2027-06-10", "order")],
  expectedFrom: { checkedAt: "2026-12-08T00:00:00.000Z", dates: [exam("2026-06-04", "order")] },
  sourceIds: ["notice", "order"],
};

describe(carryLookups, () => {
  it("keeps what a lookup wrote while a reading that states no days was being merged", () => {
    const merged = { ...READ, questionCount: 26 };

    expect(
      carryLookups({ datesChanged: false, latest: LOOKED_UP, merged, read: READ }),
    ).toStrictEqual({
      ...merged,
      dates: LOOKED_UP.dates,
      expectedFrom: LOOKED_UP.expectedFrom,
      sourceIds: ["notice", "order"],
    });
  });

  it("lets a reading that states the days keep its own", () => {
    const merged = { ...READ, dates: [exam("2027-06-11", "notice")] };

    expect(
      carryLookups({ datesChanged: true, latest: LOOKED_UP, merged, read: READ }).dates,
    ).toStrictEqual(merged.dates);
  });
});
