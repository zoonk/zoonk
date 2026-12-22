import { describe, expect, it } from "vitest";
import { type LiveCallTurn, getLiveCallStartupInput } from "./live-call-startup-input";

function turnsOf(count: number, text: string): LiveCallTurn[] {
  return Array.from({ length: count }, (_turn, index) => ({
    speaker: index % 2 === 0 ? "character" : "learner",
    text: `${text} ${index}`,
  }));
}

describe(getLiveCallStartupInput, () => {
  it("gives what each side said as their own words, in order", () => {
    expect(
      getLiveCallStartupInput([
        { speaker: "character", text: "Hi, this is Sarah." },
        { speaker: "learner", text: "Is the flat still free?" },
      ]),
    ).toStrictEqual([
      { content: [{ text: "Hi, this is Sarah.", type: "text" }], type: "model_output" },
      { content: [{ text: "Is the flat still free?", type: "text" }], type: "user_input" },
    ]);
  });

  it("keeps only the latest turns that fit, since every reply bills them again", () => {
    // Each turn is 1,010 bytes with its framing: eight fit 8,192 tokens, nine don't.
    const turns = turnsOf(20, "é".repeat(500));
    const kept = getLiveCallStartupInput(turns).map((step) => step.content[0]?.text);

    expect(kept).toStrictEqual(turns.slice(12).map((turn) => turn.text));

    expect(getLiveCallStartupInput([{ speaker: "learner", text: "x".repeat(9000) }])).toHaveLength(
      0,
    );
  });
});
