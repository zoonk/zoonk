import { describe, expect, it } from "vitest";
import { type RollCode, countHere, markFromCards } from "./roll-marks";

const CODES: RollCode[] = [
  { key: "away", label: { en: "Away" }, meaning: "unexcused", short: "A" },
  { key: "ill", label: { en: "Ill" }, meaning: "excused", short: "I" },
  { key: "late", label: { en: "Late" }, meaning: "late", short: "L" },
];

describe(markFromCards, () => {
  it("takes whoever holds up a card as here, and keeps what was known of the rest", () => {
    const marks = markFromCards({
      codes: CODES,
      enrollmentIds: ["ana", "bo", "cai", "dee", "eli"],
      marks: new Map([
        ["bo", "ill"],
        ["cai", "ill"],
        ["dee", "late"],
      ]),
      seen: new Set(["ana", "cai", "dee"]),
    });

    expect(Object.fromEntries(marks)).toStrictEqual({ bo: "ill", dee: "late", eli: "away" });
    expect(countHere({ codes: CODES, marks, of: 5 })).toBe(3);
  });
});
