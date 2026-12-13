import { type MasteryState } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { buildPathStillNeeded } from "./still-needed";

function skill(skillId: string, areaId: string, state: MasteryState) {
  return { areaId, areaTitle: `Area ${areaId}`, name: `Skill ${skillId}`, skillId, state };
}

const skills = [
  skill("a1", "a", "new"),
  skill("a2", "a", "learning"),
  skill("a3", "a", "solid"),
  skill("b1", "b", "mastered"),
  skill("b2", "b", "learning"),
];

describe(buildPathStillNeeded, () => {
  it("lists every skill below Solid by area in plan order, keeping areas already there", () => {
    const needed = buildPathStillNeeded({
      goalKind: "learn",
      skills: [...skills, skill("c1", "c", "solid")],
      weights: new Map(),
    });

    expect(needed.rule).toBe("solid");
    expect(needed.left).toBe(3);

    expect(needed.areas.map((area) => [area.areaId, area.left.length, area.total])).toStrictEqual([
      ["a", 2, 3],
      ["b", 1, 2],
      ["c", 0, 1],
    ]);

    expect(needed.areas[0]?.left).toStrictEqual([
      { name: "Skill a1", skillId: "a1" },
      { name: "Skill a2", skillId: "a2" },
    ]);
  });

  it("asks exam goals for Solid only on skills weighted 4 or more, and Learning for the rest", () => {
    const needed = buildPathStillNeeded({
      goalKind: "exam",
      skills: [...skills, skill("b3", "b", "learning")],
      weights: new Map([
        ["a1", 1],
        ["a2", 4],
        ["a3", 5],
        ["b3", 3],
      ]),
    });

    expect(needed.rule).toBe("examWeighted");

    expect(needed.areas.flatMap((area) => area.left.map((item) => item.skillId))).toStrictEqual([
      "a1",
      "a2",
    ]);
  });

  it("puts skills outside a plan area in one row and is empty without skills", () => {
    const outside = buildPathStillNeeded({
      goalKind: "learn",
      skills: [{ ...skill("x", "x", "new"), areaId: null, areaTitle: null }],
      weights: new Map(),
    });

    expect(outside.areas).toStrictEqual([
      {
        areaId: "other",
        left: [{ name: "Skill x", skillId: "x" }],

        title: "",
        total: 1,
      },
    ]);

    expect(
      buildPathStillNeeded({ goalKind: "learn", skills: [], weights: new Map() }),
    ).toStrictEqual({ areas: [], left: 0, rule: "solid" });
  });
});
