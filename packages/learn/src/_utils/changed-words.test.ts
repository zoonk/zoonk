import { describe, expect, it } from "vitest";
import { getChangedWords } from "./changed-words";

describe(getChangedWords, () => {
  it("marks a swapped word on both sides", () => {
    expect(getChangedWords({ answer: "I live here", correct: "I've lived here" })).toStrictEqual({
      answer: [
        { changed: true, text: "I live" },
        { changed: false, text: " here" },
      ],
      correct: [
        { changed: true, text: "I've lived" },
        { changed: false, text: " here" },
      ],
    });
  });

  it("marks only the words a reorder moved", () => {
    expect(
      getChangedWords({ answer: "Ich anrufe dich morgen", correct: "Ich rufe dich morgen an" }),
    ).toStrictEqual({
      answer: [
        { changed: false, text: "Ich " },
        { changed: true, text: "anrufe" },
        { changed: false, text: " dich morgen" },
      ],
      correct: [
        { changed: false, text: "Ich " },
        { changed: true, text: "rufe" },
        { changed: false, text: " dich morgen " },
        { changed: true, text: "an" },
      ],
    });
  });

  it("marks an added word on its side alone", () => {
    expect(
      getChangedWords({ answer: "Could you to help me?", correct: "Could you help me?" }),
    ).toStrictEqual({
      answer: [
        { changed: false, text: "Could you " },
        { changed: true, text: "to" },
        { changed: false, text: " help me?" },
      ],
      correct: [{ changed: false, text: "Could you help me?" }],
    });
  });

  it("compares by character when neither sentence has a space", () => {
    expect(getChangedWords({ answer: "我吃饭了", correct: "我吃了饭" })).toStrictEqual({
      answer: [
        { changed: false, text: "我吃饭" },
        { changed: true, text: "了" },
      ],
      correct: [
        { changed: false, text: "我吃" },
        { changed: true, text: "了" },
        { changed: false, text: "饭" },
      ],
    });
  });

  it("marks nothing in identical sentences", () => {
    expect(getChangedWords({ answer: "Ich bin hier", correct: "Ich bin hier" })).toStrictEqual({
      answer: [{ changed: false, text: "Ich bin hier" }],
      correct: [{ changed: false, text: "Ich bin hier" }],
    });
  });
});
