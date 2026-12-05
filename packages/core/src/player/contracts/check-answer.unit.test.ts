import { describe, expect, it } from "vitest";
import {
  type FillBlankStepContent,
  type MatchColumnsStepContent,
  type MultipleChoiceStepContent,
} from "../../library/steps/contract/language-exercises";
import { buildAcceptedArrangeWordSequences } from "./arrange-words-answers";
import {
  checkArrangeWordsAnswer,
  checkFillBlankAnswer,
  checkMatchColumnsAnswer,
  checkMultipleChoiceAnswer,
  checkSingleMatchPair,
  checkTranslationAnswer,
} from "./check-answer";

describe(checkMultipleChoiceAnswer, () => {
  describe("multipleChoice content", () => {
    const content: MultipleChoiceStepContent = {
      options: [
        { feedback: "Correct!", id: "a", isCorrect: true, text: "A" },
        { feedback: "Wrong.", id: "b", isCorrect: false, text: "B" },
      ],
    };

    it("returns correct with feedback for correct text", () => {
      expect(checkMultipleChoiceAnswer(content, "a")).toStrictEqual({
        correctAnswer: "A",
        feedback: "Correct!",
        isCorrect: true,
      });
    });

    it("returns incorrect with feedback for wrong text", () => {
      expect(checkMultipleChoiceAnswer(content, "b")).toStrictEqual({
        correctAnswer: "A",
        feedback: "Wrong.",
        isCorrect: false,
      });
    });

    it("explains a wrong option that has no words of its own with the right option's", () => {
      const silent: MultipleChoiceStepContent = {
        options: [
          { feedback: "On means resting on top.", id: "a", isCorrect: true, text: "on the table" },
          { feedback: " ", id: "b", isCorrect: false, text: "under the chair" },
        ],
      };

      expect(checkMultipleChoiceAnswer(silent, "b")).toStrictEqual({
        correctAnswer: "on the table",
        feedback: "On means resting on top.",
        isCorrect: false,
      });
    });

    it("returns incorrect with null feedback for unknown text", () => {
      expect(checkMultipleChoiceAnswer(content, "missing")).toStrictEqual({
        correctAnswer: "A",
        feedback: null,
        isCorrect: false,
      });
    });
  });
});

describe(checkFillBlankAnswer, () => {
  const content: FillBlankStepContent = {
    answers: ["hablo", "español"],
    distractors: ["habla"],
    feedback: "Use first person singular.",
    template: "Yo [BLANK] [BLANK].",
  };

  it("returns correct for exact match", () => {
    expect(checkFillBlankAnswer(content, ["hablo", "español"])).toStrictEqual({
      correctAnswer: "Yo hablo español.",
      feedback: "Use first person singular.",
      isCorrect: true,
    });
  });

  it("returns correct for case-insensitive match", () => {
    expect(checkFillBlankAnswer(content, ["HABLO", "ESPAÑOL"])).toStrictEqual({
      correctAnswer: "Yo hablo español.",
      feedback: "Use first person singular.",
      isCorrect: true,
    });
  });

  it("returns correct with trimmed whitespace", () => {
    expect(checkFillBlankAnswer(content, ["  hablo  ", " español "])).toStrictEqual({
      correctAnswer: "Yo hablo español.",
      feedback: "Use first person singular.",
      isCorrect: true,
    });
  });

  it("returns incorrect for wrong answer", () => {
    expect(checkFillBlankAnswer(content, ["habla", "español"])).toStrictEqual({
      correctAnswer: "Yo hablo español.",
      feedback: "Use first person singular.",
      isCorrect: false,
    });
  });

  it("returns incorrect when user provides extra answers", () => {
    expect(checkFillBlankAnswer(content, ["hablo", "español", "extra"])).toStrictEqual({
      correctAnswer: "Yo hablo español.",
      feedback: "Use first person singular.",
      isCorrect: false,
    });
  });
});

describe(checkSingleMatchPair, () => {
  const content: MatchColumnsStepContent = {
    pairs: [
      { left: "A", right: "1" },
      { left: "B", right: "2" },
    ],
    question: "Match the items.",
  };

  it("returns true for a correct pair", () => {
    expect(checkSingleMatchPair(content, { left: "A", right: "1" })).toBe(true);
  });

  it("returns false for an incorrect pair", () => {
    expect(checkSingleMatchPair(content, { left: "A", right: "2" })).toBe(false);
  });
});

describe(checkMatchColumnsAnswer, () => {
  const content: MatchColumnsStepContent = {
    pairs: [
      { left: "A", right: "1" },
      { left: "B", right: "2" },
    ],
    question: "Match the items.",
  };

  it("returns correct when all pairs match with no mistakes", () => {
    const userPairs = [
      { left: "A", right: "1" },
      { left: "B", right: "2" },
    ];

    expect(checkMatchColumnsAnswer(content, userPairs, 0)).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCorrect: true,
    });
  });

  it("returns correct when all pairs match in different order with no mistakes", () => {
    const userPairs = [
      { left: "B", right: "2" },
      { left: "A", right: "1" },
    ];

    expect(checkMatchColumnsAnswer(content, userPairs, 0)).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCorrect: true,
    });
  });

  it("returns incorrect when all pairs match but mistakes > 0", () => {
    const userPairs = [
      { left: "A", right: "1" },
      { left: "B", right: "2" },
    ];

    expect(checkMatchColumnsAnswer(content, userPairs, 1)).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCorrect: false,
    });
  });

  it.each([
    -1,
    0.5,
    10_001,
    2 ** 31,
    Number.MAX_SAFE_INTEGER + 1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ])("does not award matching credit for invalid mistake count %s", (mistakes) => {
    expect(checkMatchColumnsAnswer(content, content.pairs, mistakes)).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCorrect: false,
    });
  });

  it("returns incorrect when a pair is wrong", () => {
    const userPairs = [
      { left: "A", right: "2" },
      { left: "B", right: "1" },
    ];

    expect(checkMatchColumnsAnswer(content, userPairs, 0)).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCorrect: false,
    });
  });

  it("returns incorrect when counts differ", () => {
    const userPairs = [{ left: "A", right: "1" }];

    expect(checkMatchColumnsAnswer(content, userPairs, 0)).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCorrect: false,
    });
  });

  it("returns incorrect when duplicate pair counts do not match", () => {
    const duplicateContent: MatchColumnsStepContent = {
      pairs: [
        { left: "A", right: "1" },
        { left: "A", right: "1" },
        { left: "B", right: "2" },
      ],
      question: "Match the items.",
    };

    expect(
      checkMatchColumnsAnswer(
        duplicateContent,
        [
          { left: "A", right: "1" },
          { left: "B", right: "2" },
          { left: "B", right: "2" },
        ],
        0,
      ),
    ).toStrictEqual({ correctAnswer: null, feedback: null, isCorrect: false });
  });
});

describe(checkTranslationAnswer, () => {
  it("returns correct for matching IDs", () => {
    expect(checkTranslationAnswer("word-1", "word-1")).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCorrect: true,
    });
  });

  it("returns incorrect for non-matching IDs", () => {
    expect(checkTranslationAnswer("word-1", "word-2")).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCorrect: false,
    });
  });
});

function accepted(text: string, otherOrders: string[][] = []) {
  return buildAcceptedArrangeWordSequences({ kind: "reading", otherOrders, text });
}

describe(checkArrangeWordsAnswer, () => {
  it("returns correct for matching sequence", () => {
    expect(
      checkArrangeWordsAnswer(accepted("I speak Spanish"), ["I", "speak", "Spanish"]),
    ).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCanonicalOrder: true,
      isCorrect: true,
    });
  });

  it("returns incorrect for wrong sequence", () => {
    expect(
      checkArrangeWordsAnswer(accepted("I speak Spanish"), ["Spanish", "I", "speak"]),
    ).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCanonicalOrder: false,
      isCorrect: false,
    });
  });

  it("returns incorrect when user provides extra words", () => {
    expect(
      checkArrangeWordsAnswer(accepted("I speak Spanish"), ["I", "speak", "Spanish", "well"]),
    ).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCanonicalOrder: false,
      isCorrect: false,
    });
  });

  it("matches case and punctuation insensitively", () => {
    expect(checkArrangeWordsAnswer(accepted("Hello, Lara!"), ["hello", "lara"])).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCanonicalOrder: true,
      isCorrect: true,
    });
  });

  it("distinguishes a correct other order from the canonical order", () => {
    expect(
      checkArrangeWordsAnswer(accepted("Yesterday it rained.", [["It", "rained", "yesterday."]]), [
        "It",
        "rained",
        "yesterday.",
      ]),
    ).toStrictEqual({
      correctAnswer: null,
      feedback: null,
      isCanonicalOrder: false,
      isCorrect: true,
    });
  });

  it("accepts a sentence without spaces however its tiles split it", () => {
    const greeting = accepted("昨日ご飯を食べました", [
      ["ご飯", "を", "昨日", "食", "べ", "ま", "した"],
    ]);

    expect(
      checkArrangeWordsAnswer(greeting, ["昨日", "ご飯", "を", "食", "べ", "ま", "した"]),
    ).toMatchObject({ isCanonicalOrder: true, isCorrect: true });

    expect(checkArrangeWordsAnswer(greeting, ["ご飯", "を", "昨日", "食べました"])).toMatchObject({
      isCanonicalOrder: false,
      isCorrect: true,
    });

    expect(checkArrangeWordsAnswer(greeting, ["ご飯", "昨日", "を", "食べました"])).toMatchObject({
      isCorrect: false,
    });
  });
});
