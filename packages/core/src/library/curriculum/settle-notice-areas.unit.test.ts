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
  outline = OUTLINE,
  placements,
  skills,
}: {
  outline?: ExamOutline;
  placements: { area: string; key: string; topics: string[] }[];
  skills: Skill[];
}) {
  const { graph } = applyGraphCoverage({
    coverage: { examWeights: [], missing: [], placements },
    graph: toGraph(skills),
    outline,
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

  it("follows the skill that needs it before its area's other skills, and places a skill with no area", () => {
    expect(
      areasAfter({
        placements: [
          { area: MECHANICS, key: "motion", topics: ["Кинематика"] },
          { area: THERMO, key: "gas", topics: ["МКТ"] },
          { area: MECHANICS, key: "pendulum", topics: [] },
        ],
        skills: [
          skill({ area: "Experiments", key: "pendulum" }),
          skill({ area: "Experiments", key: "thermometer" }),
          skill({ area: "", key: "vectors" }),
          skill({ area: "Mechanics", key: "motion", prerequisites: ["vectors"] }),
          skill({ area: "Thermodynamics", key: "gas", prerequisites: ["thermometer"] }),
        ],
      }),
    ).toMatchObject({ pendulum: MECHANICS, thermometer: THERMO, vectors: MECHANICS });
  });

  it("never puts a prerequisite other subjects need into one option of a choice", () => {
    const languages: ExamOutline = {
      ...OUTLINE,
      subjects: [
        { group: null, name: "Português", questions: null, topics: ["Verbos"], weight: null },
        ...["Francês", "Espanhol"].map((name) => ({
          choiceGroup: "Língua estrangeira",
          group: null,
          name,
          questions: null,
          topics: [`Verbos em ${name}`],
          weight: null,
        })),
      ],
      writtenTasks: [],
    };

    expect(
      areasAfter({
        outline: languages,
        placements: [],
        skills: [
          skill({ area: "Gramática básica", key: "verb" }),
          skill({ area: "Francês", key: "fr", prerequisites: ["verb"] }),
          skill({ area: "Espanhol", key: "es", prerequisites: ["verb"] }),
          skill({ area: "Português", key: "pt", prerequisites: ["verb"] }),
        ],
      }),
    ).toMatchObject({ verb: "Português" });
  });

  describe("an exam with several written parts", () => {
    const twoParts: ExamOutline = {
      ...OUTLINE,
      writtenTasks: [
        { description: "Show a calculation", section: "Written calculations", subjects: [] },
        { description: "Describe an experiment", section: "Written analysis", subjects: [] },
      ],
    };

    it("puts written practice in the part whose task it practices, never in a subject", () => {
      expect(
        areasAfter({
          outline: twoParts,
          placements: [{ area: MECHANICS, key: "motion", topics: ["Кинематика"] }],
          skills: [
            skill({ area: "Physics practice", key: "motion" }),
            skill({
              area: "Physics practice",
              key: "experiment",
              name: "Describe an experiment",
              outcome: true,
            }),
          ],
        }),
      ).toMatchObject({ experiment: "Written analysis", motion: MECHANICS });
    });

    it("keeps a shortened task name from becoming a separate exam section", () => {
      const outline = {
        ...twoParts,
        subjects: twoParts.subjects.map((subject, index) => ({
          ...subject,
          writtenTasks: index === 0 ? ["Describe an experiment"] : [],
        })),
      };

      expect(
        areasAfter({
          outline,
          placements: [],
          skills: [
            skill({
              area: "experiment",
              key: "report",
              name: "Describe an experiment",
              outcome: true,
            }),
          ],
        }).report,
      ).toBe("Written analysis");
    });

    it("follows the written part its area's other practice went to", () => {
      expect(
        areasAfter({
          outline: twoParts,
          placements: [
            { area: MECHANICS, key: "motion", topics: ["Кинематика"] },
            { area: "Written analysis", key: "report", topics: [] },
          ],
          skills: [
            skill({ area: "Long answers", key: "motion" }),
            skill({ area: "Long answers", key: "report", outcome: true }),
            skill({ area: "Long answers", key: "essay", outcome: true, prerequisites: ["motion"] }),
          ],
        }),
      ).toMatchObject({ essay: "Written analysis", motion: MECHANICS, report: "Written analysis" });
    });

    it("puts practice nothing ties to a part in the first part, never in a group of its own", () => {
      expect(
        areasAfter({
          outline: twoParts,
          placements: [{ area: MECHANICS, key: "motion", topics: ["Кинематика"] }],
          skills: [
            skill({ area: "Mechanics", key: "motion" }),
            skill({
              area: "Written answers",
              key: "long",
              outcome: true,
              prerequisites: ["motion"],
            }),
          ],
        }),
      ).toMatchObject({ long: "Written calculations", motion: MECHANICS });
    });
  });

  it("puts a skill nothing else ties to a section in the section of the notice topics it teaches", () => {
    expect(
      areasAfter({
        placements: [
          { area: MECHANICS, key: "motion", topics: ["Кинематика"] },
          { area: THERMO, key: "gas", topics: ["МКТ"] },
        ],
        skills: [
          skill({ area: "Mechanics", key: "motion" }),
          skill({ area: "Thermodynamics", key: "gas" }),
          skill({ area: "Experimental Methods", key: "pressure", topics: ["МКТ"] }),
        ],
      }),
    ).toMatchObject({ pressure: THERMO });
  });

  it("names a section by the notice's words, so one section never splits in two", () => {
    const english: ExamOutline = {
      ...OUTLINE,
      subjects: [
        { group: null, name: "Mechanics", questions: null, topics: ["Kinematics"], weight: null },
        {
          group: null,
          name: "Molecular physics. Thermodynamics",
          questions: null,
          topics: ["Gas laws"],
          weight: null,
        },
      ],
    };

    expect(
      areasAfter({
        outline: english,
        placements: [{ area: "Molecular physics. Thermodynamics", key: "gas", topics: [] }],
        skills: [
          skill({ area: "Mechanics", key: "motion" }),
          skill({ area: "Thermodynamics", key: "gas" }),
          skill({ area: "Molecular Physics and Thermodynamics", key: "moles" }),
        ],
      }),
    ).toMatchObject({
      gas: "Molecular physics. Thermodynamics",
      moles: "Molecular physics. Thermodynamics",
      motion: "Mechanics",
    });
  });

  it("places Mathematical Methods and prunes Experimental Methods when coverage finds no section", () => {
    const result = areasAfter({
      placements: [{ area: MECHANICS, key: "maths", topics: [] }],
      skills: [
        skill({ area: "Mathematical Methods", key: "maths" }),
        skill({ area: "Experimental Methods", key: "experiment" }),
      ],
    });

    expect(result.maths).toBe(MECHANICS);
    expect(result).not.toHaveProperty("experiment");
  });

  it("places reachable skills and drops unrelated topics even when most areas start outside the exam", () => {
    const topical = [
      skill({ area: "Waves", key: "waves" }),
      skill({ area: "Optics", key: "light", prerequisites: ["waves"] }),
      skill({ area: "Sound", key: "sound", prerequisites: ["waves"] }),
      skill({ area: "Heat", key: "heat" }),
      skill({ area: "Mechanics", key: "motion", prerequisites: ["waves"] }),
    ];

    expect(
      areasAfter({ placements: [{ area: MECHANICS, key: "motion", topics: [] }], skills: topical }),
    ).toStrictEqual({
      "coverage-1": MECHANICS,
      "coverage-2": THERMO,
      light: MECHANICS,
      motion: MECHANICS,
      sound: MECHANICS,
      waves: MECHANICS,
    });
  });
});
