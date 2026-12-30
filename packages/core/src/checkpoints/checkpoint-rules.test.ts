import { describe, expect, it } from "vitest";
import {
  type CheckpointItemCandidate,
  getMissedSkills,
  getPassMark,
  hasPassedCheckpoint,
  listTaughtSkills,
  orderFightSkills,
  planChallengeWrites,
  selectCheckpointItems,
} from "./checkpoint-rules";

describe(getPassMark, () => {
  it("needs five of seven and four of five", () => {
    expect(getPassMark(7)).toBe(5);
    expect(getPassMark(5)).toBe(4);
    expect(hasPassedCheckpoint({ correct: 5, passMark: 5 })).toBe(true);
    expect(hasPassedCheckpoint({ correct: 4, passMark: 5 })).toBe(false);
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
  it("mixes the stage's skills in turn and favors unseen traps within each", () => {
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

describe(listTaughtSkills, () => {
  const graphSkills = [
    { lessons: 2, skillId: "atoms" },
    { lessons: 1, skillId: "light" },
    { lessons: 1, skillId: "spin" },
  ];

  const items = [
    { skillId: "atoms", stageId: 1 },
    { skillId: "light", stageId: 2 },
    { skillId: "spin", stageId: 3 },
  ].map((item, index) => ({
    ...item,
    chapterId: null,
    id: `item-${index}`,
    kind: "lesson" as const,
    lessonId: `lesson-${index}`,
    lessons: null,
  }));

  const taughtBy = (stageId: number, skillIds: string[]) =>
    listTaughtSkills({ graphSkills, items, skillIds, stageId });

  it("never asks what only a later stage teaches, unless that's all there is", () => {
    expect(taughtBy(1, ["atoms", "light"])).toStrictEqual(["atoms"]);
    expect(taughtBy(2, ["atoms", "light"])).toStrictEqual(["atoms", "light"]);
    expect(taughtBy(1, ["spin"])).toStrictEqual(["spin"]);
  });
});

describe(orderFightSkills, () => {
  it("takes turns between chapters, missed skills first, then the ones never asked", () => {
    expect(
      orderFightSkills({
        chapters: [
          ["a-known", "a-new", "a-missed"],
          ["b-known", "b-new"],
        ],
        missed: new Set(["a-missed"]),
        seen: new Set(["a-known", "a-missed", "b-known"]),
      }),
    ).toStrictEqual(["a-missed", "b-new", "a-new", "b-known", "a-known"]);
  });
});

describe(planChallengeWrites, () => {
  it("writes nothing for a challenge that already has its questions", () => {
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
      { questionsPerSkill: 2, skillIds: ["b"], target: 2 },
      { questionsPerSkill: 1, skillIds: ["c"], target: 2 },
    ]);
  });

  it("writes one question on each of the first skills when the stage has more skills than missing questions", () => {
    const counts = Array.from({ length: 14 }, (_, index) => ({
      questions: index < 2 ? 1 : 0,
      skillId: `s${index}`,
    }));

    expect(planChallengeWrites(counts)).toStrictEqual([
      { questionsPerSkill: 1, skillIds: ["s2", "s3", "s4", "s5", "s6"], target: 1 },
    ]);
  });
});
