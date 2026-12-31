import { describe, expect, it } from "vitest";
import {
  getCappedLessonDurationSeconds,
  pauseTiming,
} from "../../player/contracts/completion-duration";

describe("time practicing a language", () => {
  it("gives credit for two active minutes but none for a language screen left open longer", () => {
    const start = new Date("2026-10-15T16:00:00Z");
    const now = new Date("2026-10-15T16:04:31Z");

    const timing = pauseTiming({
      lesson: true,
      now,
      timing: { activeAt: start.toISOString(), elapsedMs: 0 },
    });

    const answers = [
      { answeredAt: new Date("2026-10-15T16:02:00Z") },
      { answeredAt: new Date("2026-10-15T16:04:01Z") },
    ];

    expect(getCappedLessonDurationSeconds({ answers, schoolLanguage: true, timing })).toBe(150);
    expect(getCappedLessonDurationSeconds({ answers, timing })).toBe(271);
  });
});
