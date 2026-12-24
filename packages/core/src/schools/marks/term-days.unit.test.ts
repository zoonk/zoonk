import { describe, expect, it } from "vitest";
import { getTermSpan } from "./term-days";

describe(getTermSpan, () => {
  it("runs from midnight to midnight at the school, its last evening included", () => {
    const { after, from } = getTermSpan({
      term: { ends: "2027-01-12", starts: "2026-08-17" },
      timeZone: "America/Chicago",
    });

    // Summer time on the first day, and winter's on the last.
    expect(from.toISOString()).toBe("2026-08-17T05:00:00.000Z");
    expect(after.toISOString()).toBe("2027-01-13T06:00:00.000Z");
  });
});
