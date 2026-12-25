import { describe, expect, it } from "vitest";
import { type ExamDate, type ExamEdition } from "./blueprint-contract";
import { carryLookups } from "./blueprint-lookups";
import { EMPTY_BLUEPRINT_CONTENT } from "./empty-blueprint-content";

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
  ...EMPTY_BLUEPRINT_CONTENT.edition,
  annexHashes: {},
  sourceHash: "hash-1",
  sourceIds: ["notice"],
  year: 2027,
};

const LOOKED_UP: ExamEdition = {
  ...READ,
  annexHashes: { order: "order-hash" },
  dates: [exam("2027-06-10", "order")],
  expectedFrom: { checkedAt: "2026-12-08T00:00:00.000Z", dates: [exam("2026-06-04", "order")] },
  sourceIds: ["notice", "order"],
};

describe(carryLookups, () => {
  it("keeps what a lookup wrote, and the hash of the document it read, while a reading that states no days was being merged", () => {
    const merged = { ...READ, questionCount: 26 };

    expect(
      carryLookups({
        changedFields: new Set(["edition.questionCount"]),
        latest: { ...LOOKED_UP, oneDatePerCandidate: true },
        merged,
        read: READ,
        reading: merged,
      }),
    ).toStrictEqual({
      ...merged,
      annexHashes: { order: "order-hash" },
      dates: LOOKED_UP.dates,
      expectedFrom: LOOKED_UP.expectedFrom,
      oneDatePerCandidate: true,
      sourceIds: ["notice", "order"],
    });
  });

  it("lets a reading that states the days keep its own", () => {
    const merged = { ...READ, dates: [exam("2027-06-11", "notice")] };

    expect(
      carryLookups({
        changedFields: new Set(["edition.dates"]),
        latest: LOOKED_UP,
        merged,
        read: READ,
        reading: merged,
      }).dates,
    ).toStrictEqual(merged.dates);
  });

  it("keeps the days a lookup wrote when the reading moves only a registration date", () => {
    const deadline = (date: string): ExamDate => ({
      ...exam(date, "notice"),
      kind: "registrationEnd",
    });

    const read = { ...READ, dates: [deadline("2027-01-01")] };
    const latest = { ...LOOKED_UP, dates: [deadline("2027-01-01"), exam("2027-06-10", "order")] };
    const reading = { ...READ, dates: [deadline("2027-01-10")] };

    expect(
      carryLookups({
        changedFields: new Set(["edition.dates"]),
        latest,
        merged: reading,
        read,
        reading,
      }).dates,
    ).toStrictEqual([deadline("2027-01-10"), exam("2027-06-10", "order")]);
  });
});
