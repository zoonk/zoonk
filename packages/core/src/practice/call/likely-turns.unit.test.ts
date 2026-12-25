import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { describe, expect, it } from "vitest";
import { HEARD_LINES } from "../_test-utils/heard-lines";
import { type PracticeState, moveMood, startMood } from "../mood";
import { opensDoor } from "./doors";
import { isSameTurn, listLikelyTurns } from "./likely-turns";

function findStage({ reveal, tally }: PracticeState) {
  if (tally.isHolding) {
    return "held";
  }

  if (tally.hasOffer) {
    return "doubted";
  }

  return reveal === "all" ? "known" : "opening";
}

/** Every line somebody good may say from here, two lines deep into each call. */
function* playGood(state: PracticeState, depth = 0): Generator<boolean> {
  for (const marks of HEARD_LINES.good[findStage(state)]) {
    const heard = { ...NO_MARKS, ...marks };
    const next = moveMood({ line: heard, state });

    if (opensDoor({ heard, state: next })) {
      yield listLikelyTurns(state).some((turn) => isSameTurn(turn, next.turn));
    }

    if (depth < 2 && !next.leaves) {
      yield* playGood(next, depth + 1);
    }
  }
}

describe(listLikelyTurns, () => {
  it("has most answers written before the marks come, or somebody good waits in silence for them", () => {
    const starts = (["annoyed", "listening"] as const).map((mood) =>
      startMood({ isHard: false, needsAsking: true, starts: mood }),
    );

    const found = starts.flatMap((state) => [...playGood(state)]);

    expect(found.filter(Boolean).length / found.length).toBeGreaterThan(0.6);
  });

  it("never pays for more than two", () => {
    const start = startMood({ isHard: true, needsAsking: true, starts: "annoyed" });
    const offered = moveMood({ line: { ...NO_MARKS, fits: true, offered: true }, state: start });

    expect(listLikelyTurns(start)).toHaveLength(2);
    expect(listLikelyTurns(offered)).toHaveLength(1);
  });
});
