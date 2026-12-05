import { type ExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { describe, expect, it } from "vitest";
import { applyGraphCoverage } from "./add-coverage-skills";
import { type GoalSkillGraph } from "./save-goal-skills";

type Skill = GoalSkillGraph["skills"][number];

const MECHANICS = "Механика";
const THERMO = "Молекулярная физика. Термодинамика";
const PAPER = "Экзаменационная работа";

const OUTLINE: ExamOutline = {
  name: "ЕГЭ по физике",
  notes: [],
  subjects: [
    { group: null, name: MECHANICS, questions: null, topics: ["Кинематика"], weight: null },
    { group: null, name: THERMO, questions: null, topics: ["МКТ"], weight: null },
  ],
  topicFrequency: [],
  writtenTasks: [
    { description: "Задача 24: расчётная задача", section: PAPER, subjects: [] },
    { description: "Задача 25: расчётная задача", section: PAPER, subjects: [] },
  ],
};

function skill(overrides: Partial<Skill> & Pick<Skill, "area" | "key">): Skill {
  return {
    course: "physics",
    description: `Idea ${overrides.key}`,
    estimatedLessons: 3,
    examWeight: null,
    level: "beginner",
    name: `Skill ${overrides.key}`,
    phase: 1,
    prerequisites: [],
    topics: [],
    ...overrides,
  };
}

function toGraph(skills: Skill[]): GoalSkillGraph {
  return {
    courses: [{ countrySpecific: false, key: "physics", levels: ["beginner"], title: "Physics" }],
    estimatedHours: 1,
    phases: [{ estimatedHours: 1, milestone: "Physics", title: "Foundations" }],
    skills,
  };
}

function areasAfter({
  placements,
  skills,
}: {
  placements: { area: string; key: string; topics: string[] }[];
  skills: Skill[];
}) {
  const { graph } = applyGraphCoverage({
    coverage: { examWeights: [], missing: [], placements },
    graph: toGraph(skills),
    outline: OUTLINE,
  });

  return Object.fromEntries(graph.skills.map((item) => [item.key, item.area]));
}

describe("settling a plan's areas into a notice in another language", () => {
  const skills = [
    skill({ area: "Mathematical Methods", key: "vectors" }),
    skill({ area: "Mechanics", key: "motion", prerequisites: ["vectors"] }),
    skill({ area: "Mechanics", key: "forces", prerequisites: ["motion"] }),
    skill({ area: "Molecular Physics and Thermodynamics", key: "gas" }),
    skill({ area: "Molecular Physics and Thermodynamics", key: "moles" }),
    skill({ area: "Extended-Response Problems", key: "long", outcome: true }),
  ];

  it("moves every skill the check skipped into the notice's sections", () => {
    expect(
      areasAfter({
        placements: [
          { area: MECHANICS, key: "motion", topics: ["Кинематика"] },
          { area: MECHANICS, key: "forces", topics: [] },
          { area: THERMO, key: "gas", topics: ["МКТ"] },
        ],
        skills,
      }),
    ).toStrictEqual({
      forces: MECHANICS,
      gas: THERMO,
      long: PAPER,
      moles: THERMO,
      motion: MECHANICS,
      vectors: MECHANICS,
    });
  });

  it("leaves a plan that keeps its own topics as it is", () => {
    const topical = [
      skill({ area: "Waves", key: "waves" }),
      skill({ area: "Optics", key: "light", prerequisites: ["waves"] }),
      skill({ area: "Sound", key: "sound", prerequisites: ["waves"] }),
      skill({ area: "Heat", key: "heat" }),
      skill({ area: "Mechanics", key: "motion", prerequisites: ["waves"] }),
    ];

    expect(
      areasAfter({ placements: [{ area: MECHANICS, key: "motion", topics: [] }], skills: topical }),
    ).toMatchObject({ heat: "Heat", light: "Optics", motion: MECHANICS, waves: "Waves" });
  });
});
