import { describe, expect, it } from "vitest";
import { blueprintStructure, subject } from "../../library/exams/_test-utils/exam-structure";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getWrittenSections } from "./written-tasks";

const PAPER = "Prova de Conhecimentos Específicos e Redação";

const SUBJECTS = [
  subject("Conhecimentos Específicos", { group: PAPER, questions: 36 }),
  subject("Redação", { group: PAPER }),
];

function paper(kind: "objective" | "written") {
  return { sections: [{ day: 1, kind, minutes: 300, name: PAPER, questions: 36 }] };
}

function listWrittenTests(structure: ExamStructure) {
  return structure.subjects
    .filter((own) => getWrittenSections({ structure, subject: own }).length > 0)
    .map(({ name }) => name);
}

describe(getWrittenSections, () => {
  it("gives an essay in a shared paper to the essay, not to a subject the paper's name also holds", () => {
    const essay = {
      citation: { passage: "Notice", sourceId: "notice" },
      description: "One essay, up to 30 lines.",
      kind: "essay" as const,
      options: null,
      sections: [PAPER],
    };

    expect(
      listWrittenTests(
        blueprintStructure({ formats: [essay], mock: paper("objective"), subjects: SUBJECTS }),
      ),
    ).toStrictEqual(["Redação"]);
  });

  it("finds the essay of a written paper whose questions the notice doesn't list", () => {
    expect(
      listWrittenTests(blueprintStructure({ mock: paper("written"), subjects: SUBJECTS })),
    ).toStrictEqual(["Redação"]);
  });

  it.each([
    [
      "a day named for its essay and its questions alike",
      "1º dia",
      [
        subject("Linguagens", { group: "1º dia", questions: 45 }),
        subject("Redação", { group: "1º dia" }),
      ],
    ],
    [
      "a paper named after both of its tests",
      "Prova objetiva e discursiva",
      [
        subject("Contabilidade", { group: "Conhecimentos específicos", questions: 40 }),
        subject("Prova discursiva", { group: "Prova discursiva" }),
      ],
    ],
  ])("gives %s to the written test alone", (_, name, subjects) => {
    const section = { day: 1, minutes: 300, name, questions: null };
    const tasks = [{ count: 1, description: "One essay, up to 30 lines." }];

    expect(
      listWrittenTests(
        blueprintStructure({
          mock: {
            sections: [
              { ...section, kind: "objective" },
              { ...section, kind: "written", tasks },
            ],
          },
          subjects,
        }),
      ),
    ).toStrictEqual([subjects.at(-1)?.name]);
  });

  it("tells apart two written tests on one day by their own names", () => {
    const day = { day: 1, minutes: 300, name: "1º dia", questions: null };
    const tasks = [{ count: 1, description: "Up to 30 lines." }];

    const structure = blueprintStructure({
      mock: {
        sections: [
          { ...day, kind: "objective" },
          { ...day, kind: "written", ownName: "Redação", tasks },
          { ...day, kind: "written", ownName: "Peça técnica", tasks },
        ],
      },
      subjects: ["Linguagens", "Redação", "Peça técnica"].map((name, index) =>
        subject(name, { group: day.name, questions: index === 0 ? 45 : null }),
      ),
    });

    expect(
      structure.subjects.map((own) => getWrittenSections({ structure, subject: own })),
    ).toStrictEqual([[], ["Redação"], ["Peça técnica"]]);
  });
});
