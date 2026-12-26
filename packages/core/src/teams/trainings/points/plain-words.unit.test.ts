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
});
