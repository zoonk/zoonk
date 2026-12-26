import { describe, expect, it } from "vitest";
import {
  arrangedWordMarks,
  buildAcceptedArrangeWordSequences,
  matchesAcceptedArrangeWords,
} from "./arrange-words-answers";

describe(buildAcceptedArrangeWordSequences, () => {
  const canonical = ["Yesterday", "the", "bus", "arrived."];
  const other = ["The", "bus", "arrived", "yesterday."];

  it.each(["reading", "listening"] as const)(
    "accepts only the canonical and listed other orders for %s",
    (kind) => {
      const accepted = buildAcceptedArrangeWordSequences({
        kind,
        otherOrders: [other],
        text: "Yesterday the bus arrived.",
      });

      expect(accepted.sequences).toStrictEqual([canonical, other]);
      expect(matchesAcceptedArrangeWords(accepted, canonical)).toBe(true);
      expect(matchesAcceptedArrangeWords(accepted, other)).toBe(true);

      expect(matchesAcceptedArrangeWords(accepted, ["Yesterday", "bus", "the", "arrived."])).toBe(
        false,
      );

      expect(
        matchesAcceptedArrangeWords(accepted, [" THE ", "BUS!", "arrived,", "Yesterday"]),
      ).toBe(true);
    },
  );

  it("deduplicates normalized sequences while keeping the canonical first", () => {
    expect(
      buildAcceptedArrangeWordSequences({
        kind: "reading",
        otherOrders: [
          ["yesterday,", "THE", "BUS", "arrived!"],
          other,
          ["the,", "BUS", "arrived!", "YESTERDAY"],
        ],
        text: "Yesterday the bus arrived.",
      }).sequences,
    ).toStrictEqual([canonical, other]);
  });

  it("keeps a word boundary in spaced text even when the letters line up", () => {
    const accepted = buildAcceptedArrangeWordSequences({
      kind: "reading",
      otherOrders: [],
      text: "the rapist",
    });

    expect(matchesAcceptedArrangeWords(accepted, ["therapist"])).toBe(false);
  });

  it("compares spaced text word by word even with a word in a script without spaces", () => {
    const accepted = buildAcceptedArrangeWordSequences({
      kind: "reading",
      otherOrders: [],
      text: "I met 田中 yesterday",
    });

    expect(matchesAcceptedArrangeWords(accepted, ["I", "met", "田中", "yesterday"])).toBe(true);
    expect(matchesAcceptedArrangeWords(accepted, ["Imet", "田中yesterday"])).toBe(false);
  });

  it("accepts Japanese built from an older split of the same sentence", () => {
    const accepted = buildAcceptedArrangeWordSequences({
      kind: "reading",
      otherOrders: [["おはよう", "ご", "ざ", "い", "ます", "田中", "さん、"]],
      text: "田中さん、おはようございます",
    });

    expect(
      matchesAcceptedArrangeWords(accepted, [
        "田中",
        "さん、",
        "おはよう",
        "ご",
        "ざ",
        "い",
        "ます",
      ]),
    ).toBe(true);

    expect(matchesAcceptedArrangeWords(accepted, ["おはようございます", "田中さん、"])).toBe(true);

    expect(matchesAcceptedArrangeWords(accepted, ["おはよう", "田中さん、", "ございます"])).toBe(
      false,
    );
  });
});

describe(arrangedWordMarks, () => {
  it("marks only the verb moved past the rest of the sentence", () => {
    expect(
      arrangedWordMarks({
        expected: ["How", "much", "is", "the", "rent?"],
        placed: ["how", "much", "the", "rent", "is"],
      }),
    ).toStrictEqual([true, true, true, true, false]);
  });

  it("uses each occurrence once even when a repeated word loses its punctuation", () => {
    expect(
      arrangedWordMarks({ expected: ["No,", "no,", "wait!"], placed: ["no", "wait", "no"] }),
    ).toStrictEqual([true, false, true]);
  });
});
