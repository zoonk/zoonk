import { describe, expect, it } from "vitest";
import { getConversationBrainPower, getMetObjectives, readCallOutcome } from "./conversation-rules";

describe(getMetObjectives, () => {
  it("keeps the scenario's labels once each, in the scenario's order", () => {
    const objectives = [{ label: "Is it available?" }, { label: "Book a viewing" }];

    expect(
      getMetObjectives({
        labels: ["Book a viewing", "Pay now", "Book a viewing", "Is it available?"],
        objectives,
      }),
    ).toStrictEqual(["Is it available?", "Book a viewing"]);
  });
});

describe(getConversationBrainPower, () => {
  it("pays for participating, including typed answers", () => {
    expect(getConversationBrainPower({ checkpoint: null, spoke: false, testParts: null })).toBe(0);
    expect(getConversationBrainPower({ checkpoint: null, spoke: true, testParts: null })).toBe(20);
  });

  it("adds the boss bonus only when the checkpoint call is won", () => {
    expect(
      getConversationBrainPower({
        checkpoint: { kind: "boss", passed: true },
        spoke: true,
        testParts: null,
      }),
    ).toBe(420);

    expect(
      getConversationBrainPower({
        checkpoint: { kind: "finalBoss", passed: true },
        spoke: true,
        testParts: null,
      }),
    ).toBe(420);

    expect(
      getConversationBrainPower({
        checkpoint: { kind: "boss", passed: false },
        spoke: true,
        testParts: null,
      }),
    ).toBe(20);
  });
});

describe(readCallOutcome, () => {
  const goals = { objectives: [{ label: "a" }, { label: "b" }, { label: "c" }] };

  it("reads a call the previous release settled by its goals' pass mark", () => {
    const settled = { scenario: goals, spoke: null, spokenSeconds: 0, unitEvidence: null };

    expect(readCallOutcome({ ...settled, objectivesMet: ["a", "b", "c"] })).toStrictEqual({
      spoke: true,
      unitEvidence: true,
    });

    expect(readCallOutcome({ ...settled, objectivesMet: ["a"] })).toStrictEqual({
      spoke: true,
      unitEvidence: false,
    });
  });

  it("keeps what this release wrote", () => {
    expect(
      readCallOutcome({
        objectivesMet: [],
        scenario: {},
        spoke: true,
        spokenSeconds: 40,
        unitEvidence: true,
      }),
    ).toStrictEqual({ spoke: true, unitEvidence: true });
  });
});
