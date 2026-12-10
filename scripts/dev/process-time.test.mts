import { describe, expect, it } from "vitest";
import { parseElapsedMs } from "./process-time.mts";

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

describe(parseElapsedMs, () => {
  it("reads minutes, hours and days", () => {
    const days = 6;
    const hours = 2;
    const minutes = 24;
    const seconds = 17;

    expect(parseElapsedMs(`${minutes}:${seconds}`)).toBe(minutes * MINUTE_MS + seconds * SECOND_MS);

    expect(parseElapsedMs(` 0${hours}:00:${seconds}\n`)).toBe(
      hours * HOUR_MS + seconds * SECOND_MS,
    );

    expect(parseElapsedMs(`0${days}-0${hours}:${minutes}:${seconds}`)).toBe(
      days * DAY_MS + hours * HOUR_MS + minutes * MINUTE_MS + seconds * SECOND_MS,
    );
  });

  it("reads the hundredths macOS prints for CPU time", () => {
    expect(parseElapsedMs("274:22.87")).toBe(274 * MINUTE_MS + 22_870);
  });
});
