import { describe, expect, it } from "vitest";
import { type MissedGoalNote, checkMissedGoalNotes } from "./missed-goal-notes";

const OBJECTIVES = ["Is it available?", "Book a viewing", "Ask about the deposit"];

const TURNS = [
  { speaker: "character" as const, text: "Hi! Are you calling about the apartment?" },
  { speaker: "learner" as const, text: "Hello. Is available the apartment?" },
  { speaker: "character" as const, text: "Yes! Do you want to see it?" },
  { speaker: "learner" as const, text: "Maybe Saturday... I can go Saturday?" },
  { speaker: "learner" as const, text: "And the money for the... caução, how much?" },
];

function note(label: string, said: string | null): MissedGoalNote {
  return { better: `Better for ${label}`, label, said, why: `Why ${label}` };
}

function check({
  improve = null,
  missedGoals,
  objectivesMet = ["Is it available?"],
  wentWell = [],
}: {
  improve?: { better: string; said: string; why: string } | null;
  missedGoals: MissedGoalNote[];
  objectivesMet?: string[];
  wentWell?: string[];
}) {
  return checkMissedGoalNotes({
    feedback: { encouragement: "", improve, missedGoals, pronunciation: [], wentWell },
    objectives: OBJECTIVES,
    objectivesMet,
    turns: TURNS,
  }).missedGoals;
}

describe(checkMissedGoalNotes, () => {
  it("keeps one note per missed goal and drops met, unknown and repeated labels", () => {
    expect(
      check({
        missedGoals: [
          note("Is it available?", null),
          note("Book a viewing", "I can go Saturday?"),
          note("Pay the rent", null),
          note("Book a viewing", null),
          note("Ask about the deposit", null),
        ],
      }),
    ).toStrictEqual([
      note("Book a viewing", "I can go Saturday?"),
      note("Ask about the deposit", null),
    ]);
  });

  it("keeps an attempt only when it's the learner's words from one line", () => {
    expect(
      check({
        missedGoals: [
          note("Book a viewing", "i can go saturday"),
          note("Ask about the deposit", "Do you want to see it?"),
        ],
      }),
    ).toStrictEqual([
      note("Book a viewing", "i can go saturday"),
      note("Ask about the deposit", null),
    ]);

    expect(check({ missedGoals: [note("Book a viewing", "I go Saturday")] })).toStrictEqual([
      note("Book a viewing", null),
    ]);

    expect(
      check({ missedGoals: [note("Book a viewing", "the apartment? Maybe Saturday")] }),
    ).toStrictEqual([note("Book a viewing", null)]);
  });

  it("gives up a note's quote, never a phrase the result shows, past four of the learner's phrases", () => {
    const wentWell = ["Hello.", "Is available the apartment?", "Maybe Saturday"];

    expect(
      check({
        improve: { better: "How much is the deposit?", said: "how much?", why: "" },
        missedGoals: [
          note("Book a viewing", "I can go Saturday?"),
          note("Ask about the deposit", "Maybe Saturday"),
        ],
        objectivesMet: ["Is it available?"],
        wentWell,
      }),
    ).toStrictEqual([
      note("Book a viewing", null),
      note("Ask about the deposit", "Maybe Saturday"),
    ]);
  });

  it("counts a phrase used twice once, so later notes can still quote", () => {
    expect(
      check({
        improve: { better: "", said: "Is available the apartment?", why: "" },
        missedGoals: [
          note("Is it available?", "Is available the apartment?"),
          note("Book a viewing", "I can go Saturday?"),
          note("Ask about the deposit", "how much?"),
        ],
        objectivesMet: [],
        wentWell: ["Hello.", "Is available the apartment?"],
      }),
    ).toStrictEqual([
      note("Is it available?", "Is available the apartment?"),
      note("Book a viewing", "I can go Saturday?"),
      note("Ask about the deposit", "how much?"),
    ]);
  });

  it("keeps every note's quote out when the shown phrases already pass the budget", () => {
    expect(
      check({
        missedGoals: [note("Book a viewing", "I can go Saturday?")],
        wentWell: ["Hello.", "Is available the apartment?", "Maybe Saturday", "how much?", "And"],
      }),
    ).toStrictEqual([note("Book a viewing", null)]);
  });
});
