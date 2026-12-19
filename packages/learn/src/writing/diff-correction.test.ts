import { array, assert, constantFrom, property } from "fast-check";
import { describe, expect, it } from "vitest";
import { diffCorrection } from "./diff-correction";

const words = array(constantFrom("a", "há", "rios", "rios,", "Brasil", "brasil.", "—"), {
  maxLength: 8,
  minLength: 1,
});

function read(parts: ReturnType<typeof diffCorrection>, without: "right" | "wrong") {
  return parts
    .filter(({ kind }) => kind !== without)
    .map(({ text }) => text)
    .join("")
    .replaceAll(/\s+/gu, " ")
    .trim();
}

describe(diffCorrection, () => {
  it("reads back as what was written and as its correction", async () => {
    await assert(
      property(words, words, (wrote, fixed) => {
        const parts = diffCorrection({ correction: fixed.join(" "), quote: wrote.join(" ") });

        expect(read(parts, "right")).toBe(wrote.join(" "));
        expect(read(parts, "wrong")).toBe(fixed.join(" "));
      }),
    );
  });
});
