import { describe, expect, it } from "vitest";
import { type PlannedSkillGraph, toGoalPlanGraph } from "./goal-plan-graph";
import { type GoalSkillGraph } from "./save-goal-skills";

function graphSkill(overrides: Partial<PlannedSkillGraph["skills"][number]> & { key: string }) {
  return {
    area: "",
    course: "math",
    description: `Idea of ${overrides.key}`,
    estimatedLessons: 3,
    examWeight: null,
    level: "beginner" as const,
    name: `Skill ${overrides.key}`,
    phase: 1,
    prerequisites: [],
    topics: [],
    ...overrides,
  };
}

const graph: GoalSkillGraph = {
  courses: [
    { countrySpecific: false, key: "math", levels: ["beginner"], title: "Math foundations" },
    { countrySpecific: false, key: "physics", levels: ["beginner"], title: "Classical mechanics" },
  ],
  estimatedHours: 10,
  phases: [
    { estimatedHours: 4, milestone: "Solve equations", title: "Foundations" },
    { estimatedHours: 6, milestone: "Predict motion", title: "Mechanics" },
  ],
  skills: [
    graphSkill({ key: "algebra" }),
    graphSkill({ examWeight: 4, key: "vectors", phase: 1 }),
    graphSkill({ course: "physics", key: "forces", phase: 2, prerequisites: ["vectors"] }),
    graphSkill({ course: "physics", key: "unsaved", phase: 2 }),
  ],
};

describe(toGoalPlanGraph, () => {
  it("keeps teaching order, counts phases from zero and uses the course as the area", () => {
    const result = toGoalPlanGraph({
      courseIdsByKey: { math: "course-math", physics: "course-physics" },
      graph,
      idsByKey: { algebra: "skill-a", forces: "skill-f", vectors: "skill-v" },
    });

    expect(result).toStrictEqual({
      skills: [
        {
          area: "Math foundations",
          courseIds: ["course-math"],
          lessons: 3,
          name: "Skill algebra",
          round: 0,
          skillId: "skill-a",
          topics: [],
          weight: null,
        },
        {
          area: "Math foundations",
          courseIds: ["course-math"],
          lessons: 3,
          name: "Skill vectors",
          round: 0,
          skillId: "skill-v",
          topics: [],
          weight: 4,
        },
        {
          area: "Classical mechanics",
          courseIds: ["course-physics"],
          lessons: 3,
          name: "Skill forces",
          round: 1,
          skillId: "skill-f",
          topics: [],
          weight: null,
        },
      ],
    });
  });

  it("teaches a skill the Library resolved two graph skills to after what either builds on", () => {
    const career: GoalSkillGraph = {
      ...graph,
      skills: [
        graphSkill({ key: "small-case-study" }),
        graphSkill({ key: "cli-project", phase: 3 }),
        graphSkill({ key: "web-app", phase: 5, prerequisites: ["cli-project"] }),
        graphSkill({
          key: "full-stack-case-study",
          phase: 5,
          prerequisites: ["cli-project", "web-app"],
        }),
      ],
    };

    const result = toGoalPlanGraph({
      courseIdsByKey: { math: "course-math" },
      graph: career,
      idsByKey: {
        "cli-project": "skill-cli",
        "full-stack-case-study": "skill-case-study",
        "small-case-study": "skill-case-study",
        "web-app": "skill-web",
      },
    });

    expect(result.skills.map((skill) => [skill.skillId, skill.round])).toStrictEqual([
      ["skill-cli", 2],
      ["skill-web", 4],
      ["skill-case-study", 4],
    ]);
  });

  it("teaches what builds on a merged skill after it, when the copies were placed apart", () => {
    const career: GoalSkillGraph = {
      ...graph,
      skills: [
        graphSkill({ key: "small-case-study" }),
        graphSkill({ key: "publish", phase: 2, prerequisites: ["small-case-study"] }),
        graphSkill({ key: "project", phase: 3 }),
        graphSkill({ key: "full-case-study", phase: 4, prerequisites: ["project"] }),
      ],
    };

    const result = toGoalPlanGraph({
      courseIdsByKey: { math: "course-math" },
      graph: career,
      idsByKey: {
        "full-case-study": "skill-c",
        project: "skill-p",
        publish: "skill-u",
        "small-case-study": "skill-c",
      },
    });

    expect(result.skills.map((skill) => [skill.skillId, skill.round])).toStrictEqual([
      ["skill-p", 2],
      ["skill-c", 2],
      ["skill-u", 2],
    ]);
  });

  it("keeps the first copy's place, subject and courses when a merge closes a cycle", () => {
    const exam: GoalSkillGraph = {
      ...graph,
      skills: [
        graphSkill({ key: "statistics", subject: "Mathematics" }),
        graphSkill({ key: "probability", phase: 2, prerequisites: ["statistics"] }),
        graphSkill({
          course: "physics",
          key: "error-statistics",
          phase: 3,
          prerequisites: ["probability"],
          subject: "Physics",
        }),
      ],
    };

    const result = toGoalPlanGraph({
      courseIdsByKey: { math: "course-math", physics: "course-physics" },
      graph: exam,
      idsByKey: { "error-statistics": "skill-s", probability: "skill-p", statistics: "skill-s" },
    });

    expect(result.skills.map((skill) => skill.skillId)).toStrictEqual(["skill-s", "skill-p"]);

    expect(result.skills[0]).toMatchObject({
      courseIds: ["course-math", "course-physics"],
      round: 0,
      subject: "Mathematics",
    });
  });

  it("marks a career goal's outcome skills, also when the Library merged one into another skill", () => {
    const career: GoalSkillGraph = {
      ...graph,
      skills: [
        graphSkill({ key: "research" }),
        graphSkill({ key: "portfolio", outcome: true, phase: 2 }),
        graphSkill({ key: "case-study", outcome: true, phase: 2 }),
      ],
    };

    const result = toGoalPlanGraph({
      courseIdsByKey: { math: "course-math" },
      graph: career,
      idsByKey: { "case-study": "skill-r", portfolio: "skill-p", research: "skill-r" },
    });

    expect(result.skills.map((skill) => [skill.skillId, skill.outcome])).toStrictEqual([
      ["skill-r", true],
      ["skill-p", true],
    ]);
  });

  it("keeps the goal's sentence on why it needs a skill, the first copy's when the Library merged two", () => {
    const explained: PlannedSkillGraph = {
      ...graph,
      skills: [
        graphSkill({ goalConnection: "Algebra solves the force equations.", key: "algebra" }),
        graphSkill({ goalConnection: "A twin's sentence.", key: "algebra-twin" }),
        graphSkill({ key: "vectors" }),
      ],
    };

    const result = toGoalPlanGraph({
      courseIdsByKey: { math: "course-math" },
      graph: explained,
      idsByKey: { algebra: "skill-a", "algebra-twin": "skill-a", vectors: "skill-v" },
    });

    expect(result.skills.map((skill) => [skill.skillId, skill.goalConnection])).toStrictEqual([
      ["skill-a", "Algebra solves the force equations."],
      ["skill-v", undefined],
    ]);
  });

  it("keeps a skill outlined only when every copy the Library merged into it is", () => {
    const outlined: PlannedSkillGraph = {
      ...graph,
      skills: [
        graphSkill({ key: "intro", outlined: true }),
        graphSkill({ key: "intro-twin" }),
        graphSkill({ key: "vectors", outlined: true }),
        graphSkill({ course: "physics", key: "vectors-physics", outlined: true }),
        graphSkill({ key: "forces" }),
      ],
    };

    const result = toGoalPlanGraph({
      courseIdsByKey: { math: "course-math", physics: "course-physics" },
      graph: outlined,
      idsByKey: {
        forces: "skill-f",
        intro: "skill-i",
        "intro-twin": "skill-i",
        vectors: "skill-v",
        "vectors-physics": "skill-v",
      },
    });

    expect(result.skills.map((skill) => [skill.skillId, skill.outlined])).toStrictEqual([
      ["skill-i", undefined],
      ["skill-v", true],
      ["skill-f", undefined],
    ]);
  });

  it("keeps an outlined skill's topics declared empty apart from unknown ones, also when merged", () => {
    const outlined: PlannedSkillGraph = {
      ...graph,
      skills: [
        graphSkill({ key: "none", outlined: true }),
        graphSkill({ key: "unknown", outlined: true, topicsUnknown: true }),
        graphSkill({ key: "listed", outlined: true, topicsUnknown: true }),
        graphSkill({ key: "listed-twin", outlined: true, topics: ["Funções"] }),
        graphSkill({ key: "mixed", outlined: true }),
        graphSkill({ key: "mixed-twin", outlined: true, topicsUnknown: true }),
        graphSkill({ key: "ai" }),
      ],
    };

    const result = toGoalPlanGraph({
      courseIdsByKey: { math: "course-math" },
      graph: outlined,
      idsByKey: {
        ai: "skill-a",
        listed: "skill-l",
        "listed-twin": "skill-l",
        mixed: "skill-m",
        "mixed-twin": "skill-m",
        none: "skill-n",
        unknown: "skill-u",
      },
    });

    expect(result.skills.map((skill) => [skill.skillId, skill.topics])).toStrictEqual([
      ["skill-n", []],
      ["skill-u", undefined],
      ["skill-l", ["Funções"]],
      ["skill-m", undefined],
      ["skill-a", []],
    ]);
  });
});
