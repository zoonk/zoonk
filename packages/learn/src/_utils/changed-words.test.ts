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

  it("compares by character when neither sentence has a space", () => {
    expect(getChangedWords({ answer: "我吃饭了", correct: "我吃了饭" })).toStrictEqual({
      answer: { after: "", before: "我吃", changed: "饭了" },
      correct: { after: "", before: "我吃", changed: "了饭" },
    });
  });
});
