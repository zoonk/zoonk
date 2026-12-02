import { describe, expect, it } from "vitest";
import { getChangedWords } from "./changed-words";

describe(getChangedWords, () => {
  it("marks the words between what the sentences share at each end", () => {
    expect(
      getChangedWords({
        answer: "I live here since 2020.",
        correct: "I've lived here since 2020.",
      }),
    ).toStrictEqual({
      answer: { after: "here since 2020.", before: "", changed: "I live " },
      correct: { after: "here since 2020.", before: "", changed: "I've lived " },
    });
  });

  it("keeps a shared start and end around a one-word change", () => {
    expect(
      getChangedWords({ answer: "Eu comi dois pão", correct: "Eu comi dois pães" }),
    ).toStrictEqual({
      answer: { after: "", before: "Eu comi dois ", changed: "pão" },
      correct: { after: "", before: "Eu comi dois ", changed: "pães" },
    });
  });

  it("marks nothing when the sentences match", () => {
    expect(getChangedWords({ answer: "Same here", correct: "Same here" })).toStrictEqual({
      answer: { after: "", before: "Same here", changed: "" },
      correct: { after: "", before: "Same here", changed: "" },
    });
  });
});
