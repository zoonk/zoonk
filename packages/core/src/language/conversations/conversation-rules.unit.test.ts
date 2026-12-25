import { describe, expect, it } from "vitest";
import { getConversationBrainPower, getMetObjectives } from "./conversation-rules";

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
