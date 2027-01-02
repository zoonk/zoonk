import { describe, expect, it } from "vitest";
import { toPlainWords } from "./plain-words";

describe(toPlainWords, () => {
  it("tells a right answer from a wrong one, and keeps no mark the words don't need", () => {
    const words = toPlainWords({
      options: [
        { id: "a", isCorrect: false, reason: "That was last year.", text: "60 days" },
        { id: "b", isCorrect: true, reason: "The policy says so.", text: "**90** days" },
      ],
      question: "How long do they have?",
    });

    expect(words).toBe(
      "How long do they have?\n✗ 60 days\nThat was last year.\n✓ 90 days\nThe policy says so.",
    );
  });

  it("says where each card goes, and nothing only a machine reads", () => {
    const words = toPlainWords({
      fields: {
        groups: [{ id: "keep", label: "Fridge" }],
        items: [{ groupId: "keep", id: "one", text: "Open milk", why: "It spoils." }],
      },
      image: { alt: "A fridge", prompt: "Draw 12 bottles" },
      template: "categorize",
    });

    expect(words).toBe("Fridge\nOpen milk → Fridge\nIt spoils.\nA fridge");
  });

  it("reads a try on a drawing once, with what it calls wrong marked and no id of the drawing's", () => {
    const words = toPlainWords({
      drawn: {
        ask: "Pick the offer",
        drawing: "0193cfe6-604d-7fb2-ad00-f968c7542841",
        kind: "try",
        misses: [{ line: "That ended on day 30.", places: [1], word: "Money back" }],
        press: "Count the days",
        start: 0,
        works: { line: "Day 31 is past 30.", places: [2], word: "**Store credit**" },
      },
      text: "Day 31 is past 30.",
      title: "Day 31",
    });

    expect(words).toBe(
      "Day 31\nPick the offer\n✓ Store credit\nDay 31 is past 30.\n✗ Money back\nThat ended on day 30.",
    );
  });
});
