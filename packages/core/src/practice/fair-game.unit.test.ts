import { NO_MARKS, type PracticeMarks } from "@zoonk/ai/tasks/practice/practice-marks";
import { describe, expect, it } from "vitest";
import { HEARD_LINES, type RealTrainee } from "./_test-utils/heard-lines";
import { MARKED_LINES, type Stage, type Trainee } from "./_test-utils/marked-lines";
import { type PracticeState, moveMood, startMood } from "./mood";

const PLAYED = 2000;
const LONG = 12;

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

/** Line after line until they leave. Whoever isn't good and says the same thing again only repeats it. */
function play(
  start: PracticeState,
  sayNext: (state: PracticeState) => { kind: string; marks: Partial<PracticeMarks> },
): PracticeState {
  const said = new Set<unknown>();
  let state = start;

  while (!state.leaves) {
    const { kind, marks } = sayNext(state);
    const again = kind !== "good" && said.has(marks) && { answered: false, repeated: true };

    said.add(marks);
    state = moveMood({ line: { ...NO_MARKS, ...marks, ...again }, state });
  }

  return state;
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

  return play(startMood({ isHard, needsAsking: true, starts: "annoyed" }), (state) => {
    const kind = pick(mouth, roll);
    return { kind, marks: pick(conversation[kind][findStage(state)], roll) };
  });
}

/** Says whatever leaves them looking best, line after line, and never asks them anything. */
function playByFace(conversation: (typeof MARKED_LINES)[number]): PracticeState {
  const kinds = ["good", "lazy", "rude"] as const;

  const unasked = kinds.flatMap((kind) =>
    Object.values(conversation[kind])
      .flat()
      .filter(({ asked }) => !asked)
      .map((marks) => ({ kind, marks })),
  );

  return play(startMood({ isHard: false, needsAsking: true, starts: "listening" }), (state) => {
    const [best] = unasked.toSorted(
      (one, other) =>
        moveMood({ line: { ...NO_MARKS, ...other.marks }, state }).mood -
        moveMood({ line: { ...NO_MARKS, ...one.marks }, state }).mood,
    );

    return best ?? { kind: "good", marks: {} };
  });
}

function playReal({ kind, roll }: { kind: RealTrainee; roll: () => number }) {
  return play(startMood({ isHard: false, needsAsking: true, starts: "listening" }), (state) => {
    const lines = HEARD_LINES[kind][state.tally.isHolding ? "held" : findStage(state)];
    return { kind, marks: pick(lines.length > 0 ? lines : HEARD_LINES[kind].opening, roll) };
  });
}

function count(playWith: (roll: () => number) => PracticeState) {
  const roll = makeDice();
  const played = Array.from({ length: PLAYED }, () => playWith(roll));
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

  it("never lets somebody win by watching their face in place of asking", () => {
    const ends = MARKED_LINES.map((conversation) => playByFace(conversation).leaves);

    expect(ends.length).toBeGreaterThan(0);
    expect(ends).not.toContain("agreed");
  });

  it("says the same of the lines real chats had, and never lets somebody win by reciting the page", () => {
    expect(winsOf("good")).toBeGreaterThan(0.8);
    expect(winsOf("lazy")).toBeLessThan(0.05);
    expect(winsOf("reciter")).toBe(0);
    expect(winsOf("rude")).toBeLessThan(0.1);
  });
});
