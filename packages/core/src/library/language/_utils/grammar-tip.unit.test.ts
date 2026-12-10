import { describe, expect, it } from "vitest";
import { toMarkedParts } from "./grammar-tip";

describe(toMarkedParts, () => {
  it("marks a short word where it stands alone, not inside a longer one", () => {
    expect(toMarkedParts({ marks: ["is"], sentence: "This is my brother" })).toStrictEqual([
      { text: "This " },
      { mark: true, text: "is" },
      { text: " my brother" },
    ]);

    expect(toMarkedParts({ marks: ["on"], sentence: "The phone is on the table" })).toStrictEqual([
      { text: "The phone is " },
      { mark: true, text: "on" },
      { text: " the table" },
    ]);
  });

  it("marks an ending inside its word, and text in a script without spaces", () => {
    expect(toMarkedParts({ marks: ["aba"], sentence: "Esperaba el bus" })).toStrictEqual([
      { text: "Esper" },
      { mark: true, text: "aba" },
      { text: " el bus" },
    ]);

    expect(toMarkedParts({ marks: ["了"], sentence: "我吃了饭" })).toStrictEqual([
      { text: "我吃" },
      { mark: true, text: "了" },
      { text: "饭" },
    ]);
  });

  it("marks a pattern split around other words, merging marks that overlap", () => {
    expect(toMarkedParts({ marks: ["ne", "pas"], sentence: "Je ne fume pas" })).toStrictEqual([
      { text: "Je " },
      { mark: true, text: "ne" },
      { text: " fume " },
      { mark: true, text: "pas" },
    ]);

    expect(
      toMarkedParts({ marks: ["Could you", "you repeat"], sentence: "Could you repeat that?" }),
    ).toStrictEqual([{ mark: true, text: "Could you repeat" }, { text: " that?" }]);
  });

  it("keeps a sentence whole when its mark isn't in it", () => {
    expect(toMarkedParts({ marks: ["price"], sentence: "How much is it?" })).toStrictEqual([
      { text: "How much is it?" },
    ]);
  });
});
