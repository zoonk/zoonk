import { describe, expect, it } from "vitest";
import { giveIdeasCards } from "./idea-cards";

function teaching(ideaIndex: number | null) {
  return { ideaIndex, isTeaching: true };
}

const question = { ideaIndex: 2, isTeaching: false };

describe(giveIdeasCards, () => {
  it("never counts an idea the learner meets inside another idea's screen", () => {
    const ideas = [
      { text: "One arrow, one square." },
      { text: "The order matters." },
      { text: "A list in order is an algorithm." },
      { text: "Testing it is simulating." },
    ];

    expect(
      giveIdeasCards({ cards: [teaching(0), teaching(1), question, teaching(3)], ideas }),
    ).toStrictEqual({
      ideaIndexes: [0, 1, 1, 2],
      ideas: [
        { text: "One arrow, one square." },
        { text: "The order matters. A list in order is an algorithm." },
        { text: "Testing it is simulating." },
      ],
    });
  });

  it("names the screen that teaches an idea when the labels left it out", () => {
    const ideas = [
      { text: "Table" },
      { text: "Column chart" },
      { text: "Rows" },
      { text: "Words" },
    ];

    const cards = [teaching(0), teaching(1), teaching(null), teaching(null), teaching(3)];

    expect(giveIdeasCards({ cards, ideas })).toStrictEqual({
      ideaIndexes: [0, 1, null, 2, 3],
      ideas,
    });
  });
});
