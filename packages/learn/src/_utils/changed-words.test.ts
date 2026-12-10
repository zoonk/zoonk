import { describe, expect, it } from "vitest";
import { getChangedWords } from "./changed-words";

describe(getChangedWords, () => {
  it.each([
    {
      answer: "I live here",
      case: "a swapped word on both sides",
      correct: "I've lived here",
      expected: {
        answer: [
          { changed: true, text: "I live" },
          { changed: false, text: " here" },
        ],
        correct: [
          { changed: true, text: "I've lived" },
          { changed: false, text: " here" },
        ],
      },
    },
    {
      answer: "Ich anrufe dich morgen",
      case: "only the words a reorder moved",
      correct: "Ich rufe dich morgen an",
      expected: {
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
      },
    },
    {
      answer: "Could you to help me?",
      case: "an added word on its side alone",
      correct: "Could you help me?",
      expected: {
        answer: [
          { changed: false, text: "Could you " },
          { changed: true, text: "to" },
          { changed: false, text: " help me?" },
        ],
        correct: [{ changed: false, text: "Could you help me?" }],
      },
    },
    {
      answer: "我吃饭了",
      case: "by character when neither sentence has a space",
      correct: "我吃了饭",
      expected: {
        answer: [
          { changed: false, text: "我吃饭" },
          { changed: true, text: "了" },
        ],
        correct: [
          { changed: false, text: "我吃" },
          { changed: true, text: "了" },
          { changed: false, text: "饭" },
        ],
      },
    },
  ])("marks $case", ({ answer, correct, expected }) => {
    expect(getChangedWords({ answer, correct })).toStrictEqual(expected);
  });
});
