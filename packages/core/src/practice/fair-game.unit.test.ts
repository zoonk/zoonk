import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { describe, expect, it } from "vitest";
import { HEARD_LINES, type RealTrainee } from "./_test-utils/heard-lines";
import { MARKED_LINES, type Stage, type Trainee } from "./_test-utils/marked-lines";
import { type PracticeState, moveMood, startMood } from "./mood";

const PLAYED = 2000;
/** The longest a practice should take from somebody who tries. */
const LONG = 12;

/** How often each kind of line comes out of somebody's mouth. */
type Habits = Partial<Record<Trainee, number>>;

/** The same numbers every time, so a failure is a changed rule. */
function makeDice(): () => number {
  let seed = 7;

  return () => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
}

function pick<Item>(items: readonly Item[], roll: () => number): Item {
  const item = items[Math.floor(roll() * items.length)];

  if (item === undefined) {
    throw new Error("Nothing to pick from");
  }

  return item;
}

function findStage({ reveal, tally }: PracticeState): Stage {
  if (tally.hasOffer) {
    return "doubted";
  }

  return reveal === "all" ? "known" : "opening";
}

function playOne({
  habits,
  isHard,
  roll,
}: {
  habits: Habits;
  isHard: boolean;
  roll: () => number;
}) {
  const conversation = pick(MARKED_LINES, roll);

  const mouth = (["good", "lazy", "rude"] as const).flatMap((kind) =>
    Array.from({ length: habits[kind] ?? 0 }, () => kind),
  );

  const said = new Set<unknown>();
  let state = startMood({ isHard, needsAsking: true, starts: "annoyed" });

  while (!state.leaves) {
    const kind = pick(mouth, roll);
    const marks = pick(conversation[kind][findStage(state)], roll);
    // The bank is small: somebody good would word it anew, and the others really do say it again.
    const again = kind !== "good" && said.has(marks) && { answered: false, repeated: true };

    said.add(marks);
    state = moveMood({ line: { ...NO_MARKS, ...marks, ...again }, state });
  }

  return state;
}

/** The same, with lines from whole chats real models had, on pages with other goals and other limits. */
function playReal({ kind, roll }: { kind: RealTrainee; roll: () => number }) {
  const said = new Set<unknown>();
  let state = startMood({ isHard: false, needsAsking: true, starts: "listening" });

  while (!state.leaves) {
    const lines = HEARD_LINES[kind][state.tally.isHolding ? "held" : findStage(state)];
    const marks = pick(lines.length > 0 ? lines : HEARD_LINES[kind].opening, roll);
    const again = kind !== "good" && said.has(marks) && { answered: false, repeated: true };

    said.add(marks);
    state = moveMood({ line: { ...NO_MARKS, ...marks, ...again }, state });
  }

  return state;
}

function count(play: (roll: () => number) => PracticeState) {
  const roll = makeDice();
  const played = Array.from({ length: PLAYED }, () => play(roll));
  const lines = played.map((state) => state.lines).toSorted((first, second) => first - second);

  return {
    long: lines[Math.floor(PLAYED * 0.95)] ?? 0,
    wins: played.filter(({ leaves }) => leaves === "agreed").length / PLAYED,
  };
}

function playMany(habits: Habits, isHard = false) {
  return count((roll) => playOne({ habits, isHard, roll }));
}

function winsOf(kind: RealTrainee): number {
  return count((roll) => playReal({ kind, roll })).wins;
}

/** Whole conversations put together from lines a real model marked, played by the real rules. */
describe("over thousands of conversations", () => {
  it("lets somebody good win, hard or not, without a long conversation", () => {
    for (const isHard of [false, true]) {
      const { long, wins } = playMany({ good: 1 }, isHard);

      expect(wins).toBeGreaterThan(0.95);
      expect(long).toBeLessThanOrEqual(LONG);
    }
  });

  it("forgives somebody good who slips into a stock phrase now and then", () => {
    const { long, wins } = playMany({ good: 3, lazy: 1 });

    expect(wins).toBeGreaterThan(0.85);
    expect(long).toBeLessThanOrEqual(LONG);
  });

  it("almost never lets somebody lazy win, and never somebody rude", () => {
    expect(playMany({ lazy: 1 }).wins).toBeLessThan(0.05);
    expect(playMany({ rude: 1 }).wins).toBe(0);
    expect(playMany({ lazy: 1, rude: 1 }).wins).toBeLessThan(0.05);
  });

  it("says the same of the lines real chats had, and never lets somebody win by reciting the page", () => {
    expect(winsOf("good")).toBeGreaterThan(0.8);
    expect(winsOf("lazy")).toBeLessThan(0.05);
    expect(winsOf("reciter")).toBe(0);
    // Somebody rude who says sorry and then does everything right may still get there.
    expect(winsOf("rude")).toBeLessThan(0.1);
  });
});
