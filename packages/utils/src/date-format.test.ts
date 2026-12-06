import { describe, expect, it } from "vitest";
import { formatIsoDate } from "./date-format";

const today = "2026-11-15";

function inEnglish(
  isoDate: string,
  options: Omit<Parameters<typeof formatIsoDate>[0], "isoDate" | "locale" | "today"> = {},
) {
  return formatIsoDate({ isoDate, locale: "en", today, ...options });
}

describe(formatIsoDate, () => {
  it("writes a data row's date short and a sentence's date whole", () => {
    expect(inEnglish("2026-12-14")).toBe("Dec 14");
    expect(inEnglish("2026-12-14", { role: "sentence" })).toBe("December 14");
  });
});
