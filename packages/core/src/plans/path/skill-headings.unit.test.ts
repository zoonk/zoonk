import { describe, expect, it } from "vitest";
import { type PlanGraphSkill } from "./plan-state";
import { listSkillHeadings } from "./skill-headings";

const HUMANITIES = "Ciências Humanas";

function skill(skillId: string, attrs: Partial<PlanGraphSkill>): PlanGraphSkill {
  return { area: HUMANITIES, lessons: 3, name: skillId, phase: 0, skillId, weight: null, ...attrs };
}

const subject = {
  name: HUMANITIES,
  topicGroups: [
    { name: "História", topics: ["Primeira República", "Era Vargas"] },
    { name: "Geografia", topics: ["Cartografia", "Clima"] },
  ],
};

describe(listSkillHeadings, () => {
  it("names the notice heading most of each skill's topics fall under", () => {
    const headings = listSkillHeadings({
      graph: {
        phases: [{ milestone: null, name: "Base" }],
        skills: [
          skill("republic", { topics: ["Primeira República", "Era Vargas"] }),
          skill("maps", { topics: ["Cartografia", "Primeira República", "Clima"] }),
          skill("unknown", { topics: ["Outro tema"] }),
          skill("math", { area: "Matemática", topics: ["Primeira República"] }),
        ],
      },
      structure: { subjects: [subject] },
    });

    expect(headings).toStrictEqual(
      new Map([
        ["republic", "História"],
        ["maps", "Geografia"],
      ]),
    );
  });

  it("names none when the subject has a single heading", () => {
    const headings = listSkillHeadings({
      graph: {
        phases: [{ milestone: null, name: "Base" }],
        skills: [skill("republic", { topics: ["Primeira República"] })],
      },
      structure: { subjects: [{ ...subject, topicGroups: subject.topicGroups.slice(0, 1) }] },
    });

    expect(headings.size).toBe(0);
  });
});
