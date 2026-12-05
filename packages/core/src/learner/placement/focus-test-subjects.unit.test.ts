import { describe, expect, it } from "vitest";
import { NO_EXAM_PICKS } from "../../exams/choices/exam-choices";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { type PlanGraph } from "../../plans/planner/plan-state";
import { listTestSubjects } from "./focus-test-subjects";

const CITATION = { passage: "From the notice.", sourceId: "source" };

function subject(name: string, shortName: string | null = null) {
  return { citation: CITATION, name, questions: 45, shortName, topics: [], weight: null };
}

const STRUCTURE: ExamStructure = {
  formats: [],
  mock: null,
  rules: [],
  subjects: [
    subject("Linguagens, Códigos e suas Tecnologias"),
    subject("Matemática e suas Tecnologias", "Matemática"),
  ],
};

function graph(areas: string[]): PlanGraph {
  return {
    phases: [{ milestone: null, name: "Phase 1" }],
    skills: areas.map((area, index) => ({
      area,
      lessons: 1,
      name: `Skill ${index}`,
      phase: 0,
      skillId: `skill-${index}`,
      weight: null,
    })),
  };
}

describe(listTestSubjects, () => {
  it("calls each subject what the plan calls it, as the chooser and the exam page do", () => {
    const subjects = listTestSubjects({
      graph: graph(["Linguagens", "Matemática e suas Tecnologias"]),
      listeningSkillIds: new Set(),
      settings: { ...NO_EXAM_PICKS, skippedAreas: [] },
      structure: STRUCTURE,
    });

    expect(subjects.map(({ name, shortName }) => ({ name, shortName }))).toStrictEqual([
      { name: "Linguagens, Códigos e suas Tecnologias", shortName: "Linguagens" },
      { name: "Matemática e suas Tecnologias", shortName: "Matemática" },
    ]);
  });
});
