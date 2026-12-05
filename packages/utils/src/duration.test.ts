import { describe, expect, it } from "vitest";
import { formatDuration } from "./duration";

describe(formatDuration, () => {
  it.each([
    { expected: "0\u00A0min", totalSeconds: 0 },
    { expected: "1\u00A0sec", totalSeconds: 1 },
    { expected: "1\u00A0min", totalSeconds: 59.5 },
    { expected: "2\u00A0min", totalSeconds: 90 },
    { expected: "1\u00A0hr", totalSeconds: 3570 },
    { expected: "1\u00A0hr 30\u00A0min", totalSeconds: 5400 },
    { expected: "26\u00A0hr 1\u00A0min", totalSeconds: 93_660 },
  ])("formats $totalSeconds seconds as $expected", ({ totalSeconds, expected }) => {
    expect(formatDuration({ locale: "en", totalSeconds })).toBe(expected);
  });

  it.each([-1, Number.NaN])("shows zero minutes for an invalid duration of %s", (totalSeconds) => {
    expect(formatDuration({ locale: "en", totalSeconds })).toBe("0\u00A0min");
  });
});
