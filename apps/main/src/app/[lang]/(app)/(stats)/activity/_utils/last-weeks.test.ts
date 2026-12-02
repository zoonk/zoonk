import { describe, expect, it } from "vitest";
import { lastWeeks } from "./last-weeks";

/** Calendar days from a week's first day: 52 whole weeks, then three days of the current one. */
const DAYS = Array.from({ length: 52 * 7 + 3 }, (_, index) => index);

describe(lastWeeks, () => {
  it("starts the view on the first day of its earliest week", () => {
    const shown = lastWeeks(DAYS, 5);

    expect(shown.at(0)).toBe(48 * 7);
    expect(shown.at(-1)).toBe(DAYS.at(-1));
    expect(shown).toHaveLength(4 * 7 + 3);
  });

  it("returns every day when asked for more weeks than there are", () => {
    expect(lastWeeks(DAYS, 60)).toStrictEqual(DAYS);
  });
});
