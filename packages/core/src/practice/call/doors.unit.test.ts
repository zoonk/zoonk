import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { describe, expect, it } from "vitest";
import { type HeardLine, moveMood, startMood } from "../mood";
import { opensDoor } from "./doors";

const START = { isHard: false, needsAsking: true, starts: "annoyed" } as const;

/** Plays lines and says, for each, whether the voice had to be given its words. */
function play(lines: readonly HeardLine[]): boolean[] {
  const { doors } = lines.reduce(
    ({ doors: before, state }, heard) => {
      const next = moveMood({ line: heard, state });
      return { doors: [...before, opensDoor({ heard, state: next })], state: next };
    },
    { doors: [] as boolean[], state: startMood(START) },
  );

  return doors;
}

describe(opensDoor, () => {
  it("leaves small talk to the voice and gives it what only our rules may say", () => {
    const sorry = { ...NO_MARKS, apologized: true };
    const asks = { ...NO_MARKS, asked: true };
    const tooLate = { ...NO_MARKS, misses: "when" as const, offered: true };
    const good = { ...NO_MARKS, fits: true, offered: true };
    const answers = { ...NO_MARKS, answered: true, fits: true };

    // A sorry, a question, a poor offer, a good one it can ask about by itself, and the answer that wins.
    expect(play([sorry, asks, tooLate, good, answers])).toStrictEqual([
      false,
      true,
      true,
      false,
      true,
    ]);
  });

  it("gives it the secret again when they ask again, since they may have talked over it", () => {
    const asks = { ...NO_MARKS, asked: true };

    expect(play([asks, asks, "silence"])).toStrictEqual([true, true, false]);
  });
});
