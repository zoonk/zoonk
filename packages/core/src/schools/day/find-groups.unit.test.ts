import { describe, expect, it } from "vitest";
import { type LatestAnswer, type Need, findStuckGroups } from "./find-groups";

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

const need = (personId: string, day = 2): Need => ({
  answeredAt: at(day),
  personId,
  skillId: "ratios",
});

describe(findStuckGroups, () => {
  it("puts together who made the same wrong choice, and not who has got it right since", () => {
    const groups = findStuckGroups({
      latest: [
        ...["ana", "ben", "caio"].map((id) => answer(id, 1, { picked: 2 })),
        answer("dora", 3, { isRight: true, picked: 0, questionKey: "q7" }),
        answer("eva", 1, { picked: 1 }),
      ],
      needs: [],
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

  it("puts together who needs a hand with one skill, the largest group first", () => {
    const groups = findStuckGroups({
      latest: ["fay", "gil", "hugo"].map((id) => answer(id, 4, { picked: 1, skillId: "percent" })),
      needs: ["ana", "ben", "caio", "dora"].map((id) => need(id)),
      students: 26,
    });

    expect(groups.map(({ personIds, skillId }) => [skillId, personIds.length])).toStrictEqual([
      ["ratios", 4],
      ["percent", 3],
    ]);
  });

  it("names a student once, by what they all said when they said the same", () => {
    const groups = findStuckGroups({
      latest: ["ana", "ben", "caio"].map((id) => answer(id, 2, { picked: 2 })),
      needs: ["ana", "ben", "caio"].map((id) => need(id)),
      students: 26,
    });

    expect(groups.map(({ choice }) => choice?.picked)).toStrictEqual([2]);
  });

  it("names the same students once for two mistakes they made on one sheet", () => {
    const sheet = ["ana", "ben", "caio"].flatMap((id) => [
      answer(id, 2, { picked: 2 }),
      answer(id, 2, { picked: 0, questionKey: "q2" }),
    ]);

    const other = ["dora", "eva", "fay"].map((id) =>
      answer(id, 2, { picked: 0, questionKey: "q2" }),
    );

    const groups = findStuckGroups({ latest: [...sheet, ...other], needs: [], students: 26 });

    expect(groups.map(({ choice, personIds }) => [choice?.questionKey, personIds])).toStrictEqual([
      ["q2", ["ana", "ben", "caio", "dora", "eva", "fay"]],
    ]);
  });

  it("says nothing about two who guessed alike in a big class", () => {
    const latest = ["ana", "ben"].map((id) => answer(id, 1, { picked: 2 }));

    expect(findStuckGroups({ latest, needs: [], students: 26 })).toStrictEqual([]);
    expect(findStuckGroups({ latest, needs: [], students: 8 })).toHaveLength(1);
  });
});
