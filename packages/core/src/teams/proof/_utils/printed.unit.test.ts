import { describe, expect, it } from "vitest";
import { readPrintedDay } from "./printed-day";
import { isSameName } from "./same-name";

describe(readPrintedDay, () => {
  it.each([
    ["September 14, 2026", "2026-09-14"],
    ["Sept. 14th, 2026", "2026-09-14"],
    ["São Paulo, 14 de setembro de 2026", "2026-09-14"],
    ["14 września 2026 r.", "2026-09-14"],
    ["2026年9月14日", "2026-09-14"],
    ["14/09/2026", "2026-09-14"],
    ["2026-09-14", "2026-09-14"],
    ["04/03/2026", "2026-03-04"],
  ])("reads %s", (text, day) => {
    expect(readPrintedDay(text, "dayFirst")).toBe(day);
  });

  it.each([
    "September 2026",
    "2026",
    "valid for 2 years",
    "14 rugsėjo 2026",
    "31/02/2026",
    "12 to 14 September 2026",
    "",
  ])("says nothing of %s, which isn’t one whole day", (text) => {
    expect(readPrintedDay(text, "dayFirst")).toBeNull();
  });
});

describe(isSameName, () => {
  it.each([
    ["João B. Ferreira", "João Batista Ferreira"],
    ["PARK, NINA", "Nina Park"],
    ["Nina Park", "nina park"],
  ])("takes %s for %s", (printed, name) => {
    expect(isSameName(printed, name)).toBe(true);
  });

  it.each([
    ["Nina Parker", "Nina Park"],
    ["Tina Park", "Nina Park"],
    ["Nina", "Nina Park"],
    ["João Ferreira", "João Batista"],
  ])("never takes %s for %s", (printed, name) => {
    expect(isSameName(printed, name)).toBe(false);
  });
});
