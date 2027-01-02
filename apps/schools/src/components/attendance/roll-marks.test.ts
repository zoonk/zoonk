import { describe, expect, it } from "vitest";
import { NO_TAPS, type RollCode, countHere, markFromCards, putTaps, tapTo } from "./roll-marks";

const CODES: RollCode[] = [
  { key: "away", label: { en: "Away" }, meaning: "unexcused", short: "A" },
  { key: "ill", label: { en: "Ill" }, meaning: "excused", short: "I" },
  { key: "late", label: { en: "Late" }, meaning: "late", short: "L" },
];

describe(tapTo, () => {
  it("keeps what others said since, and says what the screen showed when each student was tapped", () => {
    const old = new Map([["cai", "ill"]]);
    const first = tapTo({ marks: old, next: new Map([...old, ["ana", "away"]]), taps: NO_TAPS });
    const taps = tapTo({ marks: old, next: new Map([["ana", "late"]]), taps: first });

    // Meanwhile the office said that Bo is ill, and so is Ana.
    const newer = new Map([
      ["ana", "ill"],
      ["bo", "ill"],
      ["cai", "ill"],
    ]);

    expect(Object.fromEntries(putTaps({ as: "now", marks: newer, taps }))).toStrictEqual({
      ana: "late",
      bo: "ill",
    });

    expect(Object.fromEntries(putTaps({ as: "was", marks: newer, taps }))).toStrictEqual({
      bo: "ill",
      cai: "ill",
    });
  });
});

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
