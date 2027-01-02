import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { describe, expect, it } from "vitest";
import { type HeardLine, moveMood, startMood } from "../mood";
import { opensDoor } from "./doors";

const START = { isHard: false, needsAsking: true, starts: "annoyed" } as const;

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
  it("leaves small talk to the voice, and has our writer go on after any question and whenever an offer is on the table", () => {
    const sorry = { ...NO_MARKS, apologized: true };
    const asks = { ...NO_MARKS, asked: true };
    const asksLimit = { ...NO_MARKS, askedLimit: true };
    const tooLate = { ...NO_MARKS, misses: "when" as const, offered: true };
    const good = { ...NO_MARKS, fits: true, offered: true };
    const answers = { ...NO_MARKS, answered: true, fits: true };

    expect(play([sorry, asksLimit, asks, tooLate, sorry, good, sorry, answers])).toStrictEqual([
      false,
      true,
      true,
      true,
      false,
      true,
      true,
      true,
    ]);
  });

  it("gives it the secret again when they ask again, since they may have talked over it", () => {
    const asks = { ...NO_MARKS, asked: true };

    expect(play([asks, asks, "silence"])).toStrictEqual([true, true, false]);
  });
});
