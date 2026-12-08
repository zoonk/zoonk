import { describe, expect, it } from "vitest";
import { PAST_DATE, TOO_CLOSE, everythingAt, foundTime } from "../../_test-utils/time-answers";
import { getShownMinutes, toPickedMinutes, toStudyWeek, waitsForSuggestion } from "./schedule-time";

describe(getShownMinutes, () => {
  const SHOWN = { fallback: 60, first: foundTime(), found: foundTime(), picked: null };

  it("shows the screen's own time until the plan's first answer, so there's always a time to save", () => {
    expect(getShownMinutes({ ...SHOWN, first: null, found: null })).toBe(60);
  });

  it("starts on the plan's suggestion and follows it as the days change", () => {
    expect(getShownMinutes(SHOWN)).toBe(35);
    expect(getShownMinutes({ ...SHOWN, found: foundTime(everythingAt(30)) })).toBe(30);
  });

  it("keeps the first suggestion when other days have none", () => {
    expect(getShownMinutes({ ...SHOWN, found: foundTime(TOO_CLOSE) })).toBe(35);
  });

  it("keeps the learner's own time over the suggestion", () => {
    expect(getShownMinutes({ ...SHOWN, picked: 90 })).toBe(90);
  });

  it("opens on the recommended time when the screen starts on it, whatever the plan suggests", () => {
    expect(getShownMinutes({ ...SHOWN, first: null })).toBe(60);
    expect(getShownMinutes({ ...SHOWN, first: null, picked: 35 })).toBe(35);
  });

  it("keeps the screen's own time when it started without a suggestion, whatever the days find later", () => {
    const tooClose = foundTime(TOO_CLOSE);

    expect(getShownMinutes({ ...SHOWN, first: tooClose, found: tooClose })).toBe(60);
    expect(getShownMinutes({ ...SHOWN, first: tooClose, found: foundTime() })).toBe(60);
  });

  it("falls back to the screen's own time when no suggestion comes", () => {
    const first = foundTime(PAST_DATE);

    expect(getShownMinutes({ ...SHOWN, first, found: first })).toBe(60);
  });
});

describe(waitsForSuggestion, () => {
  const WAITING = { failed: false, first: foundTime(), follows: true, found: null, picked: null };

  it("marks the time while the suggestion shown is still the one for the days before", () => {
    expect(waitsForSuggestion(WAITING)).toBe(true);
  });

  it("marks the screen's own time until the plan's first answer, where the suggestion will take its place", () => {
    expect(waitsForSuggestion({ ...WAITING, first: null })).toBe(true);
    expect(waitsForSuggestion({ ...WAITING, first: null, follows: false })).toBe(false);
  });

  it("goes on with the plan's answer for the days shown, or the learner's own time", () => {
    expect(waitsForSuggestion({ ...WAITING, found: foundTime({ recommendedMinutes: 50 }) })).toBe(
      false,
    );

    expect(waitsForSuggestion({ ...WAITING, picked: 35 })).toBe(false);
  });

  it("never waits for an answer that isn't coming, or on a time that doesn't follow one", () => {
    expect(waitsForSuggestion({ ...WAITING, failed: true })).toBe(false);
    expect(waitsForSuggestion({ ...WAITING, first: foundTime(PAST_DATE) })).toBe(false);
  });
});

describe(toPickedMinutes, () => {
  it("follows the suggestion again when the learner picks it back", () => {
    expect(toPickedMinutes({ first: foundTime(), found: foundTime(), minutes: 35 })).toBeNull();
  });

  it("keeps the suggestion as the learner's own on a screen that started on the recommended time", () => {
    expect(toPickedMinutes({ first: null, found: foundTime(), minutes: 35 })).toBe(35);
  });

  it("keeps any other time as the learner's own", () => {
    expect(toPickedMinutes({ first: foundTime(), found: foundTime(), minutes: 30 })).toBe(30);
  });

  it("keeps the suggestion as the learner's own on a screen that started without one", () => {
    expect(toPickedMinutes({ first: foundTime(TOO_CLOSE), found: foundTime(), minutes: 35 })).toBe(
      35,
    );
  });
});

describe(toStudyWeek, () => {
  it("leaves out a weekend time equal to the weekdays'", () => {
    expect(toStudyWeek({ days: [1, 6], minutes: 30, weekend: 30 })).toStrictEqual({
      studyDays: [1, 6],
    });

    expect(toStudyWeek({ days: [1, 6], minutes: 30, weekend: 60 })).toStrictEqual({
      studyDays: [1, 6],
      weekendMinutes: 60,
    });
  });
});
