import { type PlanItemKind } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import {
  type CheckpointItemCandidate,
  getBossSkillIds,
  getMissedSkills,
  getPassMark,
  hasPassedCheckpoint,
  planChallengeWrites,
  selectCheckpointItems,
} from "./checkpoint-rules";

describe(getPassMark, () => {
  it("needs seven of ten, scaled to the questions asked", () => {
    expect(getPassMark(10)).toBe(7);
    expect(getPassMark(8)).toBe(6);
    expect(hasPassedCheckpoint({ correct: 7, passMark: 7 })).toBe(true);
    expect(hasPassedCheckpoint({ correct: 6, passMark: 7 })).toBe(false);
  });
});

function candidate(
  id: string,
  skillId: string,
  { seen = false, trap = false }: { seen?: boolean; trap?: boolean } = {},
): CheckpointItemCandidate {
  return { hasMisconceptions: trap, id, seen, skillId };
}

describe(selectCheckpointItems, () => {
  it("mixes the phase's skills in turn and favors unseen traps within each", () => {
    const candidates = [
      candidate("a-plain", "a"),
      candidate("a-trap-seen", "a", { seen: true, trap: true }),
      candidate("a-trap", "a", { trap: true }),
      candidate("b-plain", "b"),
      candidate("b-seen", "b", { seen: true }),
    ];

    expect(selectCheckpointItems({ candidates, skillIds: ["a", "b"] })).toStrictEqual([
      "a-trap",
      "b-plain",
      "a-trap-seen",
      "b-seen",
      "a-plain",
    ]);
  });
});

describe(getMissedSkills, () => {
  it("lists the skills a lost duel missed, the most missed first", () => {
    expect(
      getMissedSkills([
        { isCorrect: false, skillId: "a" },
        { isCorrect: false, skillId: "b" },
        { isCorrect: true, skillId: "c" },
        { isCorrect: false, skillId: "b" },
        { isCorrect: false, skillId: null },
      ]),
    ).toStrictEqual(["b", "a"]);
  });
});

function planItem({
  id,
  kind = "lesson",
  phase,
  position,
  scheduledFor = null,
  skillId = null,
}: {
  id: string;
  kind?: PlanItemKind;
  phase: number;
  position: number;
  scheduledFor?: Date | null;
  skillId?: string | null;
}) {
  return { chapterId: null, id, kind, lessonId: null, phase, position, scheduledFor, skillId };
}

describe(getBossSkillIds, () => {
  const skills = [
    { id: "atoms", phase: 0 },
    { id: "light", phase: 0 },
    { id: "spin", phase: 2 },
  ];

  const graphSkills = [
    { lessons: 2, skillId: "atoms" },
    { lessons: 1, skillId: "light" },
    { lessons: 1, skillId: "spin" },
  ];

  const items = [
    planItem({ id: "lesson-atoms", phase: 0, position: 0, skillId: "atoms" }),
    planItem({ id: "lesson-light", phase: 0, position: 1, skillId: "light" }),
    planItem({ id: "boss-0", kind: "boss", phase: 0, position: 2 }),
    planItem({ id: "lesson-atoms-2", phase: 1, position: 3, skillId: "atoms" }),
    planItem({ id: "boss-1", kind: "boss", phase: 1, position: 4 }),
    planItem({ id: "lesson-spin", phase: 2, position: 5, skillId: "spin" }),
    planItem({ id: "boss-2", kind: "boss", phase: 2, position: 6 }),
    planItem({ id: "boss-3", kind: "boss", phase: 3, position: 7 }),
  ];

  const itemSkillIds = new Map(items.map((item) => [item.id, item.skillId ? [item.skillId] : []]));

  const askedBy = (id: string) =>
    getBossSkillIds({
      boss: items.find((item) => item.id === id) ?? planItem({ id, phase: 0, position: 0 }),
      graphSkills,
      itemSkillIds,
      items,
      skills,
    });

  it("asks the skills its phase finished", () => {
    expect(askedBy("boss-0")).toStrictEqual(["atoms", "light"]);
    expect(askedBy("boss-2")).toStrictEqual(["spin"]);
  });

  it("asks what a phase's lessons study when it finished no skill of its own", () => {
    expect(askedBy("boss-1")).toStrictEqual(["atoms"]);
  });

  it("asks everything studied up to a phase that has no lessons", () => {
    expect(askedBy("boss-3")).toStrictEqual(["atoms", "light", "spin"]);
  });
});

describe(planChallengeWrites, () => {
  it("writes nothing for a challenge that already has its ten questions", () => {
    expect(
      planChallengeWrites([
        { questions: 6, skillId: "a" },
        { questions: 4, skillId: "b" },
      ]),
    ).toStrictEqual([]);
  });

  it("writes exactly what's missing, on the skills with fewest questions first", () => {
    expect(
      planChallengeWrites([
        { questions: 3, skillId: "a" },
        { questions: 0, skillId: "b" },
        { questions: 1, skillId: "c" },
      ]),
    ).toStrictEqual([
      { questionsPerSkill: 1, skillIds: ["a"], target: 4 },
      { questionsPerSkill: 3, skillIds: ["b"], target: 3 },
      { questionsPerSkill: 2, skillIds: ["c"], target: 3 },
    ]);
  });

  it("writes one question on each of the first skills when the phase has more skills than missing questions", () => {
    const counts = Array.from({ length: 14 }, (_, index) => ({
      questions: index < 2 ? 1 : 0,
      skillId: `s${index}`,
    }));

    expect(planChallengeWrites(counts)).toStrictEqual([
      {
        questionsPerSkill: 1,
        skillIds: ["s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9"],
        target: 1,
      },
    ]);
  });
});
