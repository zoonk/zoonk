import { describe, expect, it } from "vitest";
import { exam, part, subject } from "../../library/exams/_test-utils/exam-structure";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getWrittenPartShare } from "./written-part-share";

const citation = { passage: "…", sourceId: "notice" };
const FIRST = "Prova de Conhecimentos Gerais";
const SECOND = "Prova de Conhecimentos Específicos e Redação";
const AREAS = ["Linguagens", "Ciências Humanas", "Ciências da Natureza", "Matemática"];

const essay = { count: 1, description: "Redação de até 30 linhas", key: "essay", points: 28 };

const HALVES = [
  { parts: [FIRST], share: 0.5 },
  { parts: [SECOND], share: 0.5 },
];

function unesp(finalShares = HALVES): ExamStructure {
  return exam({
    finalShares,
    marking: [
      { citation, format: null, part: SECOND, points: 2, questions: 36, wrongPoints: null },
    ],
    parts: [part(FIRST, 90, 90), part(SECOND, 36, 100)],
    sections: [
      { day: 1, kind: "objective", minutes: 300, name: FIRST, questions: 90 },
      { day: 2, kind: "objective", minutes: 300, name: SECOND, questions: 36 },
      { day: 2, kind: "written", minutes: 300, name: SECOND, questions: null, tasks: [essay] },
    ],
    subjects: [
      ...AREAS.map((name) => subject(name, { group: FIRST, otherGroups: [SECOND] })),
      subject("Redação", { group: SECOND }),
    ],
  });
}

describe(getWrittenPartShare, () => {
  it("gives Unesp's essay its 28 of phase two's 100 points, not the whole phase", () => {
    expect(getWrittenPartShare({ part: SECOND, structure: unesp() })).toBeCloseTo(0.14);
  });

  it("keeps a written test that is its own final-score term at that term's share", () => {
    const structure = exam({
      finalShares: [
        { parts: ["Prova objetiva"], share: 0.6 },
        { parts: ["Prova discursiva"], share: 0.4 },
      ],
      sections: [
        { day: 1, kind: "objective", minutes: 240, name: "Prova objetiva", questions: 80 },
        {
          day: 1,
          kind: "written",
          minutes: 120,
          name: "Prova discursiva",
          questions: null,
          tasks: [{ ...essay, points: 40 }],
        },
      ],
      subjects: [
        subject("Língua Portuguesa", { group: "Prova objetiva", questions: 80 }),
        subject("Prova discursiva", { group: "Prova discursiva" }),
      ],
    });

    expect(getWrittenPartShare({ part: "Prova discursiva", structure })).toBe(0.4);
  });

  it("gives no share when no final-score term names the written part", () => {
    expect(getWrittenPartShare({ part: SECOND, structure: unesp([]) })).toBeNull();
  });

  it("counts only what the written test's subject takes of the written part's term", () => {
    const structure = exam({
      finalShares: [
        { parts: ["Objective"], share: 0.5 },
        { parts: ["Written"], share: 0.5 },
      ],
      sections: [
        { day: 1, kind: "objective", minutes: 240, name: "Objective", questions: 40 },
        { day: 2, kind: "written", minutes: 240, name: "Written", questions: null, tasks: [essay] },
      ],
      subjects: [subject("History", { group: "Written", otherGroups: ["Objective"] })],
    });

    expect(getWrittenPartShare({ part: "Written", structure })).toBe(0.5);
  });

  it("counts a choice's written options once, as a candidate sits one", () => {
    const structure = exam({
      finalShares: [
        { parts: ["Objective"], share: 0.6 },
        { parts: ["Written"], share: 0.4 },
      ],
      sections: [
        { day: 1, kind: "objective", minutes: 240, name: "Objective", questions: 60 },
        { day: 2, kind: "written", minutes: 240, name: "Written", questions: null, tasks: [essay] },
      ],
      subjects: [
        subject("Portuguese", { group: "Objective", questions: 60 }),
        ...["English", "French"].map((name) =>
          subject(name, { choiceGroup: "Language", group: "Written" }),
        ),
      ],
    });

    expect(getWrittenPartShare({ part: "Written", structure })).toBe(0.4);
  });
});
