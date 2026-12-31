import { levelTestQuestions } from "@zoonk/testing/fixtures/level-tests";
import { CEFR_LEVELS, type CefrLevel } from "@zoonk/utils/cefr";
import { describe, expect, it } from "vitest";
import { getLevelTestPlanning } from "./_utils/level-test-planning";
import { getLevelTestStart } from "./_utils/level-test-start-score";
import { type LevelTestBank, type LevelTestProgress } from "./level-test-contract";

const BANK: LevelTestBank = {
  questions: levelTestQuestions(CEFR_LEVELS, { count: 4 }),
  speaking: [],
};

type Answer = LevelTestProgress["answers"][number];
type Taken = [CefrLevel, boolean | null];

function answer(id: string, correct: boolean | null): Answer {
  return { answerIndex: correct === null ? null : Number(!correct), correct, durationMs: 0, id };
}

function takeSkill(skill: "reading" | "listening", taken: readonly Taken[]): Answer[] {
  return taken.map(([level, correct], index) => answer(`${skill}-${level}-${index}`, correct));
}

function deferred(level: CefrLevel): Answer {
  return {
    answerIndex: null,
    audioDeferred: true,
    durationMs: 0,
    id: `listening-${level}-3`,
    skipped: true,
  };
}

function place(level: string | null, answers: Answer[]) {
  const progress = { answers, speaking: null, ...getLevelTestStart(level) };
  const input = { bank: BANK, progress, start: progress.start };

  const { planningStart, scores, startingSkill } = getLevelTestPlanning({
    input,
    level,
    skipped: undefined,
  });

  return {
    scores,
    start: planningStart === null ? null : CEFR_LEVELS[planningStart],
    startingSkill,
  };
}

const STRONG_READING: Taken[] = [
  ["A2", true],
  ["B1", true],
  ["B2", true],
  ["C1", true],
];

describe("a level test cut short", () => {
  it("starts the plan where the reading answers place a learner who said intermediate and then put listening off", () => {
    const reading = takeSkill("reading", [
      ["B1", null],
      ["A2", null],
      ["A1", null],
      ["A1", true],
    ]);

    expect(place("intermediate", [...reading, deferred("B1")])).toMatchObject({
      scores: { reading: 0 },
      start: "A1",
      startingSkill: "reading",
    });
  });

  it("keeps a learner who reads past the level they said at that level when listening was put off", () => {
    const reading = takeSkill("reading", [
      ["B1", true],
      ["B2", true],
      ["C2", null],
      ["B2", null],
    ]);

    const listening = takeSkill("listening", [
      ["B1", true],
      ["B2", true],
    ]);

    expect(place("intermediate", [...reading, ...listening, deferred("C2")]).start).toBe("B1");
  });

  it("starts a learner who said they hold a simple conversation past A1 once A1 answers bear it out, and at A1 when none do", () => {
    const takeBoth = (taken: readonly Taken[]) => [
      ...takeSkill("reading", taken),
      ...takeSkill("listening", taken),
    ];

    const shaky: Taken[] = [
      ["A2", true],
      ["B1", null],
      ["A2", null],
      ["A1", true],
    ];

    const lost: Taken[] = [
      ["A2", null],
      ["A1", null],
      ["A1", null],
    ];

    expect(place("conversational", takeBoth(shaky)).start).toBe("A2");
    expect(place("basic", takeBoth(shaky)).start).toBe("A1");
    expect(place("conversational", takeBoth(lost)).start).toBe("A1");
  });

  it("starts a learner who said 'the basics' at B1 once their reading shows A2", () => {
    const answers = [...takeSkill("reading", STRONG_READING), deferred("B1")];

    expect(place("basic", answers).start).toBe("B1");
  });
});
