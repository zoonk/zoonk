import { describe, expect, it } from "vitest";
import { orderSkills } from "./skill-order";

type Skill = { rank: number; skillId: string };

const byRank = (a: Skill, b: Skill) => a.rank - b.rank;

describe(orderSkills, () => {
  it("puts every prerequisite first and picks the best ready skill otherwise", () => {
    const skills: Skill[] = [
      { rank: 3, skillId: "a" },
      { rank: 1, skillId: "b" },
      { rank: 0, skillId: "c" },
      { rank: 2, skillId: "d" },
    ];

    const ordered = orderSkills({
      compare: byRank,
      prerequisites: new Map([["c", ["a"]]]),
      skills,
    });

    expect(ordered.map((skill) => skill.skillId)).toStrictEqual(["b", "d", "a", "c"]);
  });

  it("ignores prerequisites that aren't in the plan and survives a cycle", () => {
    const skills: Skill[] = [
      { rank: 0, skillId: "a" },
      { rank: 1, skillId: "b" },
    ];

    const ordered = orderSkills({
      compare: byRank,
      prerequisites: new Map([
        ["a", ["b", "known"]],
        ["b", ["a"]],
      ]),
      skills,
    });

    expect(ordered.map((skill) => skill.skillId)).toStrictEqual(["a", "b"]);
  });
});
