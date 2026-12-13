import { describe, expect, it } from "vitest";
import { EGE } from "./_test-utils/ege-exam";
import {
  examRenames,
  renameGraphNames,
  renameSettingNames,
  renameWritingNames,
} from "./rename-stored-names";

const NAMES = new Map([
  ["Алгебра", "Algebra"],
  ["Логарифмы", "Logarithms"],
  ["Уравнения", "Equations"],
  ["Предмет по выбору", "Elective subject"],
  ["ЕГЭ", "EGE"],
  ["Профильная математика", "Advanced Mathematics"],
]);

describe(renameGraphNames, () => {
  it("renames areas, subjects, topics and headings of taken, set-aside and extra skills", () => {
    const skill = {
      area: "Алгебра",
      domain: { estimate: 4, name: "Уравнения", share: 0.5 },
      lessons: 3,
      name: "Solve logarithmic equations",
      skillId: "skill-1",
      subject: "Алгебра",
      topics: ["Логарифмы", "Векторы"],
    };

    const graph = {
      extraSkills: [{ ...skill, skillId: "skill-3" }],
      optionSkills: [{ ...skill, after: null, skillId: "skill-2" }],
      phases: [{ milestone: null, name: "Алгебра" }],
      skills: [skill],
    };

    const renamed = {
      ...skill,
      area: "Algebra",
      domain: { estimate: 4, name: "Equations", share: 0.5 },
      subject: "Algebra",
      topics: ["Logarithms", "Векторы"],
    };

    expect(
      renameGraphNames(graph, { areas: NAMES, topics: new Map([["Алгебра", NAMES]]) }),
    ).toStrictEqual({
      extraSkills: [{ ...renamed, skillId: "skill-3" }],
      optionSkills: [{ ...renamed, after: null, skillId: "skill-2" }],
      phases: graph.phases,
      skills: [renamed],
    });
  });

  it("adds nothing to a graph that stored less, and leaves what isn't a graph alone", () => {
    const graph = { skills: [{ area: null, lessons: 1, name: "Read", skillId: "skill-1" }] };

    expect(
      renameGraphNames(graph, { areas: NAMES, topics: new Map([["Алгебра", NAMES]]) }),
    ).toStrictEqual(graph);

    expect(renameGraphNames(null, { areas: NAMES, topics: new Map() })).toBeNull();
  });
});

describe(renameSettingNames, () => {
  it("renames the learner's picks and the areas they focus on, skip or reduce", () => {
    const settings = {
      examChoices: [{ group: "Предмет по выбору", subjects: ["Алгебра", "Геометрия"] }],
      examSubjects: ["Алгебра"],
      focusAreas: ["Алгебра"],
      focusParts: [{ area: "Алгебра", name: "Logs", skillIds: ["skill-1"] }],
      pastBasicsAreas: ["Алгебра"],
      practiceBias: "balanced",
      reducedAreas: ["Геометрия"],
      skippedAreas: ["Алгебра"],
    };

    expect(renameSettingNames(settings, NAMES)).toStrictEqual({
      examChoices: [{ group: "Elective subject", subjects: ["Algebra", "Геометрия"] }],
      examSubjects: ["Algebra"],
      focusAreas: ["Algebra"],
      focusParts: [{ area: "Algebra", name: "Logs", skillIds: ["skill-1"] }],
      pastBasicsAreas: ["Algebra"],
      practiceBias: "balanced",
      reducedAreas: ["Геометрия"],
      skippedAreas: ["Algebra"],
    });
  });

  it("adds no setting a plan never stored", () => {
    expect(renameSettingNames({ practiceBias: "balanced" }, NAMES)).toStrictEqual({
      practiceBias: "balanced",
    });
  });
});

describe(examRenames, () => {
  it("keeps identically worded topics separate by subject and treats a comma as part of the exam name", () => {
    const names = examRenames({
      after: {
        "Exam, Level 2": "Exam II",
        Алгебра: "Algebra",
        Векторы: "Vectors",
        Геометрия: "Geometry",
        "Квадратные уравнения": "Equations",
        "Профильная математика": "Math",
      },
      before: {
        Алгебра: "Algebra",
        Векторы: "Equations",
        Геометрия: "Geometry",
        "Квадратные уравнения": "Equations",
      },
      exam: { ...EGE, name: "Exam, Level 2" },
    });

    const skills = ["Algebra", "Geometry"].map((area) => ({ area, topics: ["Equations"] }));

    expect(renameGraphNames({ skills }, names)).toStrictEqual({
      skills: [skills[0], { area: "Geometry", topics: ["Vectors"] }],
    });

    expect(names.result.get("Exam, Level 2, Профильная математика")).toBe("Exam II, Math");
  });
});

describe(renameWritingNames, () => {
  it("changes the stored criterion labels and placement while keeping the grading keys", () => {
    const content = {
      question: "Алгебра",
      rubric: [{ criterion: "Уравнения", description: "Уравнения", points: 2 }],
      writing: {
        aspects: [{ criterionId: "method", description: "Алгебра", points: 2 }],
        chosenSubjects: ["Логарифмы", "Уравнения"],
        criteria: [{ id: "method", name: "Уравнения", points: 2 }],
        grading: {
          conventions: [{ text: "Логарифмы" }],
          criteria: [
            {
              awards: [{ points: 2, text: "Алгебра" }],
              citation: { passage: "Уравнения" },
              id: "method",
              parts: [{ id: "part", text: "Уравнения" }],
              text: "Уравнения",
            },
          ],
        },
        part: "Алгебра",
        subject: "Алгебра",
        taskKey: "method",
      },
    };

    expect(renameWritingNames(content, { names: NAMES, written: new Map() })).toStrictEqual({
      ...content,
      rubric: [{ criterion: "Equations", description: "Equations", points: 2 }],
      writing: {
        ...content.writing,
        chosenSubjects: ["Equations", "Logarithms"],
        criteria: [{ id: "method", name: "Equations", points: 2 }],
        grading: {
          conventions: [{ text: "Logarithms" }],
          criteria: [
            {
              awards: [{ points: 2, text: "Algebra" }],
              citation: { passage: "Уравнения" },
              id: "method",
              parts: [{ id: "part", text: "Equations" }],
              text: "Equations",
            },
          ],
        },
        part: "Algebra",
        subject: "Algebra",
      },
    });
  });
});
