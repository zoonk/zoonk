import { describe, expect, it } from "vitest";
import { normalizeDistractorKey, sanitizeDistractors } from "./distractors";

describe(normalizeDistractorKey, () => {
  it("normalizes punctuation, case, spacing and Unicode composition into one lookup key", () => {
    expect(normalizeDistractorKey("  Café!  ")).toBe(normalizeDistractorKey("cafe\u0301"));
  });

  it("keeps words that differ only by accents or tone marks apart", () => {
    const keys = ["ma", "má", "mà", "mả", "mã", "mạ"].map((word) => normalizeDistractorKey(word));

    expect(new Set(keys).size).toBe(keys.length);
    expect(normalizeDistractorKey("tú")).not.toBe(normalizeDistractorKey("tu"));
  });
});

describe(sanitizeDistractors, () => {
  it("keeps only unique single-word distractors by default", () => {
    expect(
      sanitizeDistractors({ distractors: [" gato ", "GATO", "cão", "", "bom dia"], input: "gato" }),
    ).toStrictEqual(["cão"]);
  });

  it("dedupes normalized translation distractors without enforcing token count", () => {
    expect(
      sanitizeDistractors({
        distractors: ["boa tarde", "Boa tarde!", "bom dia", "até amanhã"],
        input: "boa noite",
        shape: "any",
      }),
    ).toStrictEqual(["boa tarde", "bom dia", "até amanhã"]);
  });

  it("keeps a whole greeting as one word in a script without spaces, and drops a sentence", () => {
    expect(
      sanitizeDistractors({
        distractors: ["ありがとうございます", "ごはん を食べてから学校へ行きます"],
        input: "すみません",
      }),
    ).toStrictEqual(["ありがとうございます"]);
  });

  it("drops phrase distractors for sentence word-bank inputs", () => {
    expect(
      sanitizeDistractors({
        distractors: ["Guten Tag", "Abend", "Fenster"],
        input: "Guten Morgen, Anna!",
        shape: "single-word",
      }),
    ).toStrictEqual(["Abend", "Fenster"]);
  });
});
