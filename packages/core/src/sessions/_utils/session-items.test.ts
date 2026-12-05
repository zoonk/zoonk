import { formatMathAnswer } from "@zoonk/utils/math-answer";
import { describe, expect, it } from "vitest";
import { discountMath, discountQuestion } from "../../library/items/_test-utils/math-problems";
import {
  gradeSessionAnswer,
  parseSessionItem,
  readRecordedAnswer,
  toSessionQuestion,
} from "./session-items";

const blockId = "0199a0b1-0000-7000-8000-00000000b10c";

const matchItem = {
  content: {
    pairs: [
      { left: "20% off", right: "Pay 80%" },
      { left: "Buy 3, pay 2", right: "About 33% off" },
      { left: "Up 10%, down 10%", right: "1% less" },
    ],
    question: "Match each deal to what you really pay.",
    reason: "A discount is part of the price.",
  },
  format: "matchPairs" as const,
  id: "0199a0b1-0000-7000-8000-000000000001",
  language: "en",
  skillId: "skill",
};

describe(toSessionQuestion, () => {
  it("shuffles the right column the same way every time, never in the pairs' order", () => {
    const item = parseSessionItem(matchItem);

    if (!item) {
      throw new Error("The match item should parse");
    }

    const first = toSessionQuestion({ blockId, item });

    expect(first.left).toStrictEqual(["20% off", "Buy 3, pay 2", "Up 10%, down 10%"]);
    expect(first.right).not.toStrictEqual(["Pay 80%", "About 33% off", "1% less"]);
    expect(toSessionQuestion({ blockId, item }).right).toStrictEqual(first.right);
    expect(first.key).toBeNull();

    expect(toSessionQuestion({ blockId, item, revealMatchKey: true }).key).toStrictEqual(
      matchItem.content.pairs.map((pair) => first.right?.indexOf(pair.right)),
    );
  });

  it("shows a board in a new order in another block", () => {
    const item = parseSessionItem({
      ...matchItem,
      content: {
        ...matchItem.content,
        pairs: Array.from({ length: 6 }, (_, index) => ({
          left: `Left ${index}`,
          right: `Right ${index}`,
        })),
      },
    });

    if (!item) {
      throw new Error("The match item should parse");
    }

    const boards = new Set(
      Array.from({ length: 10 }, (_, index) =>
        toSessionQuestion({
          blockId: `0199a0b1-0000-7000-8000-${String(index).padStart(12, "0")}`,
          item,
        }).right?.join(","),
      ),
    );

    expect(boards.size).toBeGreaterThan(1);
  });
});

const OPTION_TEXTS = ["Right", "Wrong A", "Wrong B", "Wrong C", "Wrong D", "Wrong E"];

const choiceItem = {
  content: {
    context: null,
    fixedOrder: false,
    image: null,
    options: OPTION_TEXTS.map((text, index) => ({
      isCorrect: index === 0,
      misconception: index === 0 ? null : `Picks ${text}`,
      reason: `${text} because.`,
      text,
    })),
    question: "Which one is right?",
    select: 1,
    visual: null,
  },
  format: "multipleChoice" as const,
  id: "0199a0b1-0000-7000-8000-000000000003",
  language: "en",
  skillId: "skill",
};

function parseChoice() {
  const item = parseSessionItem(choiceItem);

  if (item?.format !== "multipleChoice") {
    throw new Error("The choice item should parse");
  }

  return item;
}

const otherBlockIds = Array.from(
  { length: 5 },
  (_, index) => `0199a0b1-0000-7000-8000-${String(index).padStart(12, "0")}`,
);

describe("multiple-choice options in a block", () => {
  it("shows the same order on every read of a block, a new one in other blocks, never the stored order", () => {
    const item = parseChoice();
    const first = toSessionQuestion({ blockId, item }).options;

    const others = otherBlockIds.map(
      (other) => toSessionQuestion({ blockId: other, item }).options,
    );

    expect(toSessionQuestion({ blockId, item }).options).toStrictEqual(first);
    expect(others.some((options) => options?.join(",") !== first?.join(","))).toBe(true);

    for (const options of [first, ...others]) {
      expect(options).not.toStrictEqual(OPTION_TEXTS);
      expect(options?.toSorted()).toStrictEqual(OPTION_TEXTS.toSorted());
    }
  });

  it("grades a tap by the option at that place in the block's order", () => {
    const item = parseChoice();

    for (const shownIn of [blockId, ...otherBlockIds]) {
      const options = toSessionQuestion({ blockId: shownIn, item }).options ?? [];
      const right = options.indexOf("Right");

      const graded = options.map(
        (_, selectedIndex) =>
          gradeSessionAnswer({ answer: { selectedIndex }, blockId: shownIn, item }).isCorrect,
      );

      expect(graded).toStrictEqual(options.map((text) => text === "Right"));

      expect(
        gradeSessionAnswer({ answer: { selectedIndex: right }, blockId: shownIn, item }),
      ).toMatchObject({ correctAnswer: { selectedIndex: right }, isCorrect: true });
    }
  });

  it.each([
    { content: { fixedOrder: true }, kind: "a set whose order means something" },
    { content: { quoted: true }, kind: "a question quoted from a past paper" },
  ])("keeps the written order for $kind", ({ content }) => {
    const item = parseSessionItem({
      ...choiceItem,
      content: { ...choiceItem.content, ...content },
    });

    if (!item) {
      throw new Error("The choice item should parse");
    }

    for (const shownIn of [blockId, ...otherBlockIds]) {
      expect(toSessionQuestion({ blockId: shownIn, item }).options).toStrictEqual(OPTION_TEXTS);
    }
  });

  it("keeps the written order in the replay a missed question saves", () => {
    const item = parseChoice();
    const options = toSessionQuestion({ blockId, item }).options ?? [];
    const selectedIndex = options.findIndex((text) => text !== "Right");
    const { snapshot } = gradeSessionAnswer({ answer: { selectedIndex }, blockId, item });

    expect(snapshot.replay).toMatchObject({ item: { content: { options: item.content.options } } });
  });

  it("records a wrong tap as the option the learner saw there, with its misconception", () => {
    const item = parseChoice();
    const options = toSessionQuestion({ blockId, item }).options ?? [];
    const selectedIndex = options.findIndex((text) => text !== "Right");
    const picked = options[selectedIndex];

    expect(gradeSessionAnswer({ answer: { selectedIndex }, blockId, item })).toMatchObject({
      isCorrect: false,
      snapshot: { answer: picked, correctAnswer: "Right", misconception: `Picks ${picked}` },
    });
  });
});

describe(gradeSessionAnswer, () => {
  it("records the wrong tries in shown order and grades a repaired board wrong", () => {
    const item = parseSessionItem(matchItem);

    if (!item) {
      throw new Error("The match item should parse");
    }

    const right = toSessionQuestion({ blockId, item }).right ?? [];
    const matches = matchItem.content.pairs.map((pair) => right.indexOf(pair.right));

    const misses = [
      { left: 1, right: right.indexOf("Pay 80%") },
      { left: 0, right: right.indexOf("1% less") },
    ];

    const answer = { matches, misses };
    const graded = gradeSessionAnswer({ answer, blockId, item });

    expect(graded.isCorrect).toBe(false);
    expect(graded.snapshot.answer).toBe("Buy 3, pay 2 → Pay 80%; 20% off → 1% less");
    expect(readRecordedAnswer(graded.recorded)).toStrictEqual(answer);

    expect(gradeSessionAnswer({ answer: { matches, misses: [] }, blockId, item }).isCorrect).toBe(
      true,
    );
  });

  it("grades an out-of-range miss or a claimed miss on a right pair wrong", () => {
    const item = parseSessionItem(matchItem);

    if (!item) {
      throw new Error("The match item should parse");
    }

    const right = toSessionQuestion({ blockId, item }).right ?? [];
    const matches = matchItem.content.pairs.map((pair) => right.indexOf(pair.right));

    for (const miss of [
      { left: 0, right: right.indexOf("Pay 80%") },
      { left: 3, right: 0 },
      { left: 0, right: 3 },
    ]) {
      const graded = gradeSessionAnswer({ answer: { matches, misses: [miss] }, blockId, item });

      expect(graded.isCorrect).toBe(false);
      expect(graded.snapshot.answer).toBeNull();
    }
  });

  it("grades matches against the order the learner saw", () => {
    const item = parseSessionItem(matchItem);

    if (!item) {
      throw new Error("The match item should parse");
    }

    const right = toSessionQuestion({ blockId, item }).right ?? [];
    const matches = matchItem.content.pairs.map((pair) => right.indexOf(pair.right));

    expect(gradeSessionAnswer({ answer: { matches }, blockId, item })).toMatchObject({
      correctAnswer: { matches },
      explanation: "A discount is part of the price.",
      isCorrect: true,
    });

    const wrong = gradeSessionAnswer({ answer: { matches: matches.toReversed() }, blockId, item });

    expect(wrong.isCorrect).toBe(false);

    expect(wrong.snapshot.correctAnswer).toBe(
      "20% off → Pay 80%; Buy 3, pay 2 → About 33% off; Up 10%, down 10% → 1% less",
    );
  });

  it("counts an answer meant for another format as wrong", () => {
    const item = parseSessionItem(matchItem);

    if (!item) {
      throw new Error("The match item should parse");
    }

    expect(gradeSessionAnswer({ answer: { selectedIndex: 0 }, blockId, item }).isCorrect).toBe(
      false,
    );
  });
});

const mathItem = {
  content: {
    context: null,
    entry: { kind: "number", places: null },
    math: discountMath,
    otherSolutions: [],
    question: discountQuestion,
  },
  format: "numeric" as const,
  id: "0199a0b1-0000-7000-8000-000000000002",
  language: "en",
  skillId: "skill",
};

function parseMath() {
  const item = parseSessionItem(mathItem);

  if (item?.format !== "numeric") {
    throw new Error("The math item should parse");
  }

  return item;
}

function shown(value: number): string {
  return String(Number(value.toFixed(4)));
}

function shownMoney(value: number): string {
  return formatMathAnswer({ language: "en", unit: "R$", value });
}

function readNumbers(question: string) {
  const [price = 0, discount = 0] = (question.match(/\d+(?:\.\d+)?/gu) ?? []).map(Number);
  return { discount, paid: price * (1 - discount / 100), price, saved: (price * discount) / 100 };
}

describe(readRecordedAnswer, () => {
  it("keeps a blank or incorrect answer when a miss reopens passed-over lessons", () => {
    expect(readRecordedAnswer({ dontKnow: true, passedOverMiss: true })).toStrictEqual({
      dontKnow: true,
    });

    expect(readRecordedAnswer({ isTrue: false, passedOverMiss: true })).toStrictEqual({
      isTrue: false,
    });
  });
});

describe("math problems in a block", () => {
  it("shows the same numbers on every visit to a block and new ones in other blocks", () => {
    const item = parseMath();
    const first = toSessionQuestion({ blockId, item });

    const others = ["b1", "b2", "b3"].map(
      (otherBlockId) => toSessionQuestion({ blockId: otherBlockId, item }).question,
    );

    expect(toSessionQuestion({ blockId, item })).toStrictEqual(first);
    expect(others.some((question) => question !== first.question)).toBe(true);
    expect(first.question).toMatch(/^A shirt costs \d+ and is \d+% off\./u);
    expect(first.unit).toStrictEqual({ position: "prefix", symbol: "R$" });
  });

  it("grades against the block's numbers with the worked steps", () => {
    const item = parseMath();

    const { discount, paid, price, saved } = readNumbers(
      toSessionQuestion({ blockId, item }).question,
    );

    const graded = gradeSessionAnswer({ answer: { number: paid }, blockId, item });

    expect(graded).toMatchObject({
      correctAnswer: { number: paid },
      explanation: null,
      isCorrect: true,
      recorded: { number: paid, values: { discount, price } },
    });

    expect(graded.workedSteps).toStrictEqual([
      `${discount}% of ${price} is ${shown(saved)}.`,
      `Subtract it: you pay ${shown(paid)}.`,
    ]);
  });

  it("explains the common mistake a wrong number matches", () => {
    const item = parseMath();
    const { paid, saved } = readNumbers(toSessionQuestion({ blockId, item }).question);
    const graded = gradeSessionAnswer({ answer: { number: saved }, blockId, item });

    expect(graded).toMatchObject({
      explanation: "That's how much you save, not what you pay.",
      isCorrect: false,
      snapshot: {
        answer: shownMoney(saved),
        correctAnswer: shownMoney(paid),
        format: "numeric",
        misconception: "Computes the discount instead of the price paid",
      },
    });

    expect(gradeSessionAnswer({ answer: { selectedIndex: 0 }, blockId, item })).toMatchObject({
      isCorrect: false,
      snapshot: { answer: null },
    });
  });

  it("reads a recorded math answer without the numbers it was asked with", () => {
    const item = parseMath();
    const { discount, paid, price } = readNumbers(toSessionQuestion({ blockId, item }).question);
    const recorded = { number: paid, values: { discount, price } };

    expect(readRecordedAnswer(recorded)).toStrictEqual({ number: paid });
    expect(readRecordedAnswer({ selectedIndex: 1 })).toStrictEqual({ selectedIndex: 1 });
    expect(readRecordedAnswer({ number: "12" })).toBeNull();
  });
});
