import { describe, expect, it } from "vitest";
import { blueprintStructure, subject } from "../../library/exams/_test-utils/exam-structure";
import { loadExamFacts } from "./planner-exam-facts";

const WRITTEN = "Extended-response problems";

describe(loadExamFacts, () => {
  it("gives a written test the plan names in its own words the one paper no subject has", async () => {
    const skill = { lessons: 1, minutes: 5, name: "", outlined: false, round: 0, weight: 3 };

    const { writtenTests } = await loadExamFacts({
      blueprint: {
        edition: null,
        officialName: null,
        officialRole: null,
        structure: blueprintStructure({
          mock: {
            sections: [
              { day: null, kind: "objective", minutes: 60, name: "Test", questions: 40 },
              {
                day: null,
                kind: "written",
                minutes: 60,
                name: "Exam paper",
                questions: null,
                tasks: [{ count: 2, description: "Solve a problem." }],
              },
            ],
          },
          subjects: [subject("Mechanics", { group: "Test", questions: 40 })],
        }),
        topicFrequency: [],
      },
      goal: { examBlueprintId: null, kind: "exam", language: "en" },
      graph: {
        skills: [
          { ...skill, area: "Mechanics", skillId: "motion" },
          { ...skill, area: WRITTEN, outcome: true, skillId: "problems" },
        ],
      },
    });

    expect(writtenTests?.get(WRITTEN)).toMatchObject([{ section: "Exam paper" }]);
  });
});
