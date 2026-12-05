import { describe, expect, it } from "vitest";
import { vibrationPattern } from "./sounds";

describe(vibrationPattern, () => {
  it("waits between taps from the end of the one before", () => {
    expect(vibrationPattern("right")).toStrictEqual([10, 65, 10]);
  });

  it("plays a success as its own two pulses", () => {
    expect(vibrationPattern("shatter")).toStrictEqual([28, 752, 12, 70, 18]);
  });

  it("has nothing to play for a sound without a haptic", () => {
    expect(vibrationPattern("theme")).toStrictEqual([]);
  });
});
