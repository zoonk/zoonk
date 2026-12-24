import { describe, expect, it } from "vitest";
import { type WordsOf, replacePhones } from "./find-phones";

const without = (text: string, of: WordsOf) => replacePhones({ hide: () => "#", of, text });

const PHONES = [
  "+1 (503) 555-0143",
  "+55 11 98765-4321",
  "+447911123456",
  "(503) 555-0143",
  "(11) 98765-4321",
];

/** What a student writes about more often than anyone's phone. */
const NUMBERS = [
  "The war of 1939-1945 began on 01.09.1939.",
  "12 - 30 - 5 = -23",
  "Pi is 3.14159265 and e is 2.718281828.",
  "It is 1 000 000 km away.",
  "20 - (3 - 1) - 2 = 16",
  "The sun is 149600000 km away, or 149 600 000 km.",
  "7 900 000 000 people, 1.000.000.000 of them there",
  "10 20 30 40 50 60",
  "0 100 200 300",
  "1 2 3 4 5 6 7 8 9 10",
  "We measured 120 135 150 mm.",
  "1914-1918 and 1939 1945",
  "Read pages 1200-2500.",
  "On 2026-12-24 18:30 it was 5 degrees.",
  "123456789 + 1 = 123456790",
  "9876-1234 = 8642",
  "1234567.891011",
];

describe(replacePhones, () => {
  it.each(PHONES)("takes %s out of anything a student writes", (phone) => {
    for (const of of ["answer", "text"] as const) {
      expect(without(`Call ${phone}.`, of)).toBe("Call #.");
    }
  });

  it.each([
    "503-555-0143",
    "503.555.0143",
    "1 503 555 0143",
    "11 98765-4321",
    "06 12 34 56 78",
    "601234567",
    "5555-0143",
    "3333 2211",
  ])("takes %s out of a text, and never out of a lesson's answer", (phone) => {
    expect(without(`My mom is ${phone}, call her`, "text")).toBe("My mom is #, call her");
    expect(without(phone, "answer")).toBe(phone);
  });

  it.each([", ", ". ", ": ", " - ", "-- ", "\n"])(
    "takes a phone out after %j and before it",
    (mark) => {
      expect(without(`Call me${mark}503-555-0143${mark}please`, "text")).toBe(
        `Call me${mark}#${mark}please`,
      );
    },
  );

  it.each(NUMBERS)("leaves %j as the student wrote it", (words) => {
    expect(without(words, "text")).toBe(words);
    expect(without(words, "answer")).toBe(words);
  });

  it("takes any long number out of a message, as families' always were", () => {
    expect(without("Call 555 01 43 11 or 2026-12-24", "message")).toBe("Call # or #");
  });
});
