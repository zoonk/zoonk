import { describe, expect, it } from "vitest";
import { toVisibleWords } from "./visible-words";

describe(toVisibleWords, () => {
  it.each([
    ["  How do I\n\tpay in euros? ", "How do I pay in euros?"],
    ["👨‍👩‍👧 plan 👋🏽 ❤️ 🏴󠁧󠁢󠁥󠁮󠁧󠁿", "👨‍👩‍👧 plan 👋🏽 ❤️ 🏴󠁧󠁢󠁥󠁮󠁧󠁿"],
    ["نمی‌خواهم", "نمی‌خواهم"],
    ["क्‍ष", "क्‍ष"],
    ["Refund\u{E0061}\u{E0070}\u202E me", "Refund me"],
    ["\u200B\u200D \u3164\u2800\uFE0F\u0000", ""],
  ])("shows %j as %j", (typed, shown) => {
    expect(toVisibleWords(typed)).toBe(shown);
  });
});
