import { describe, expect, it } from "vitest";
import { findLongSentences } from "./reading-level";

describe(findLongSentences, () => {
  it("counts a formula as one word, whichever delimiters it has", () => {
    const letters = "a + b + c + d + e + f + g + h + i + j + k + l + m + n + o + p + q + r + s + t";
    const text = String.raw`Solve \(${letters}\) or \[${letters}\] or $${letters}$ for the sum of every letter here.`;

    expect(findLongSentences({ level: "beginner", text })).toStrictEqual([]);
  });
});
