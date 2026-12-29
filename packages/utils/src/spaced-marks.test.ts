import { describe, expect, it } from "vitest";
import { keepSpacedMarks, splitMarkAtStart } from "./spaced-marks";

const NBSP = "\u00A0";

describe(keepSpacedMarks, () => {
  it("keeps a spaced French mark on the line of the word it follows", () => {
    expect(keepSpacedMarks("En haut : « les gâteaux ». Compris ? Oui ! Bien ; merci ?!")).toBe(
      `En haut${NBSP}: «${NBSP}les gâteaux${NBSP}». Compris${NBSP}? Oui${NBSP}! Bien${NBSP}; merci${NBSP}?!`,
    );
  });

  it("adds no space and leaves times, addresses, code and German quotes as written", () => {
    const text =
      "Canada: oui! À 14:00, https://zoonk.com/?q=1 ou :root et !important. Er sagte »Hallo« und ging.";

    expect(keepSpacedMarks(text)).toBe(text);

    expect(keepSpacedMarks("color: red !important ?q :root")).toBe(
      "color: red !important ?q :root",
    );
  });
});

describe("a beginner's line in a script without spaces", () => {
  it.each([
    ["わたしは アンナです", "わ|た|し|は ア|ン|ナ|で|す"],
    ["In こんにちは (konnichiwa)", "In こ|ん|に|ち|は (konnichiwa)"],
  ])("breaks between its words, never inside one: %s", (text, whole) => {
    expect(keepSpacedMarks(text).replaceAll("\u2060", "|")).toBe(whole);
  });

  it.each([
    ["わたしはアンナです", "わたしはアンナです"],
    [
      "日本です。 毎年たくさんの人が春に桜を見に行きます。",
      "毎年たくさんの人が春に桜を見に行きます。",
    ],
  ])("still breaks inside a clause nobody spaced: %s", (text, clause) => {
    expect(keepSpacedMarks(text)).toContain(clause);
  });
});

describe(splitMarkAtStart, () => {
  it("takes the closing marks after a box, with or without a space, and never part of a word", () => {
    const marks = [`${NBSP}: trois`, "\u202F? Oui", ".", "), puis", "’s", ".5", " « oui »", " et"];

    expect(marks.map((text) => splitMarkAtStart(text).mark)).toStrictEqual([
      `${NBSP}:`,
      "\u202F?",
      ".",
      "),",
      "",
      "",
      "",
      "",
    ]);
  });
});
