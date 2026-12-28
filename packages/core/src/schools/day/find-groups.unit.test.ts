import { describe, expect, it } from "vitest";
import { type LatestAnswer, findNeeds, findStuckGroups } from "./find-groups";

const at = (day: number) => new Date(Date.UTC(2026, 9, day));

function answer(personId: string, day: number, given: Partial<LatestAnswer> = {}): LatestAnswer {
  return {
    answeredAt: at(day),
    assignmentId: "quiz",
    isRight: false,
    personId,
    picked: null,
    questionKey: "q1",
    skillId: "ratios",
    ...given,
  };
}

describe(findStuckGroups, () => {
  it("puts together who made the same wrong choice, and not who has got it right since", () => {
    const groups = findStuckGroups({
      answers: [
        ...["ana", "ben", "caio"].map((id) => answer(id, 1, { picked: 2 })),
        answer("dora", 1, { picked: 2 }),
        answer("dora", 3, { isRight: true, picked: 0, questionKey: "q7" }),
        answer("eva", 1, { picked: 1 }),
      ],
      students: 26,
    });

    expect(groups).toStrictEqual([
      {
        answeredAt: at(1),
        choice: { assignmentId: "quiz", picked: 2, questionKey: "q1" },
        personIds: ["ana", "ben", "caio"],
        skillId: "ratios",
      },
    ]);
  });

  it("puts together who missed the same skill twice in a row, and asks for one group at a time", () => {
    const twice = (id: string) => [answer(id, 1, { questionKey: "q1" }), answer(id, 2)];

    const groups = findStuckGroups({
      answers: [
        ...["ana", "ben", "caio", "dora"].flatMap((id) => twice(id)),
        // Once isn't a pattern.
        answer("eva", 2),
        ...["fay", "gil", "hugo"].map((id) => answer(id, 4, { picked: 1, skillId: "percent" })),
      ],
      students: 26,
    });

    expect(groups.map(({ personIds, skillId }) => [skillId, personIds.length])).toStrictEqual([
      ["ratios", 4],
      ["percent", 3],
    ]);
  });

  it("says nothing about two who guessed alike in a big class", () => {
    const answers = ["ana", "ben"].map((id) => answer(id, 1, { picked: 2 }));

    expect(findStuckGroups({ answers, students: 26 })).toStrictEqual([]);
    expect(findStuckGroups({ answers, students: 8 })).toHaveLength(1);
  });
});

describe(findNeeds, () => {
  it("names who missed a skill twice in a row or made a group's mistake, and nobody who missed it once", () => {
    const answers = [
      ...["ana", "ben", "caio"].map((id) => answer(id, 1, { picked: 2 })),
      answer("dora", 1, { questionKey: "q2" }),
      answer("dora", 2, { questionKey: "q3" }),
      answer("eva", 1, { picked: 1 }),
      answer("fay", 1, { questionKey: "q2" }),
      answer("fay", 2, { isRight: true, questionKey: "q3" }),
    ];

    const needs = findNeeds({ answers, groups: findStuckGroups({ answers, students: 26 }) });

    expect(needs.map(({ personId, skillId }) => [personId, skillId])).toStrictEqual([
      ["ana", "ratios"],
      ["ben", "ratios"],
      ["caio", "ratios"],
      ["dora", "ratios"],
    ]);
  });
});
