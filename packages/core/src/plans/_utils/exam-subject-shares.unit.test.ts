import { describe, expect, it } from "vitest";
import {
  blueprintStructure,
  exam,
  part,
  subject,
} from "../../library/exams/_test-utils/exam-structure";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { type PlanGraph } from "../path/plan-state";
import {
  getAreaShares,
  getExamSubjectShares,
  getLessonShares,
  getScoredAreas,
  getSkillAreaShares,
} from "./exam-subject-shares";

const citation = { passage: "passage", sourceId: "source" };

function graphOf(areas: string[]): PlanGraph {
  return {
    skills: areas.map((area, index) => ({
      area,
      lessons: 4,
      name: `Skill ${index}`,
      round: 0,
      skillId: `skill-${index}`,
      weight: 3,
    })),
  };
}

const enem: ExamStructure = blueprintStructure({
  subjects: [
    subject("Linguagens", { questions: 45 }),
    subject("Ciências Humanas", { questions: 45 }),
    subject("Ciências da Natureza", { questions: 45 }),
    subject("Matemática", { questions: 45 }),
    subject("Redação"),
  ],
});

describe(getExamSubjectShares, () => {
  it("gives a subject without a count (the essay) an average subject's share", () => {
    const shares = getExamSubjectShares({
      graph: graphOf([
        "Linguagens",
        "Ciências Humanas",
        "Ciências da Natureza",
        "Matemática",
        "Redação",
        "Estratégia de prova",
      ]),
      structure: enem,
    });

    expect(shares).toStrictEqual([
      { areas: ["Linguagens"], share: 0.25 },
      { areas: ["Ciências Humanas"], share: 0.25 },
      { areas: ["Ciências da Natureza"], share: 0.25 },
      { areas: ["Matemática"], share: 0.25 },
      { areas: ["Redação"], share: 0.25 },
    ]);
  });

  it("leaves subjects the plan doesn't teach out, and plans that don't follow the notice", () => {
    expect(
      getExamSubjectShares({ graph: graphOf(["Matemática", "Linguagens"]), structure: enem }),
    ).toStrictEqual([
      { areas: ["Linguagens"], share: 0.25 },
      { areas: ["Matemática"], share: 0.25 },
    ]);

    expect(
      getExamSubjectShares({
        graph: graphOf(["Ecologia", "Eletricidade", "Funções", "Matemática"]),
        structure: enem,
      }),
    ).toBeNull();
  });
});

describe(getScoredAreas, () => {
  it("knows an exam's subjects when their points and questions don't add up, unlike a class test's steps", () => {
    const areas = ["Languages", "Mathematics", "Essay"];

    const mixed = exam({
      method: "itemResponseTheory",
      parts: [part("Languages", 45), part("Mathematics", 45), part("Essay", null, 1000)],
      subjects: [
        subject("Languages", { questions: 45 }),
        subject("Mathematics", { questions: 45 }),
        subject("Essay"),
      ],
    });

    const classTest = blueprintStructure({ subjects: areas.map((area) => subject(area)) });

    expect(getAreaShares({ graph: graphOf(areas), structure: mixed })).toBeNull();

    expect(getScoredAreas({ graph: graphOf(areas), structure: mixed })).toStrictEqual(
      new Set(areas),
    );

    expect(getScoredAreas({ graph: graphOf(areas), structure: classTest })).toBeNull();
  });
});

describe(getAreaShares, () => {
  it("gives each area its subject's share when the notice states most of them", () => {
    const shares = getAreaShares({
      graph: graphOf(["Linguagens", "Ciências da Natureza", "Redação", "Estratégia de prova"]),
      structure: enem,
    });

    expect(shares).toStrictEqual(
      new Map([
        ["Linguagens", 0.25],
        ["Ciências da Natureza", 0.25],
        ["Redação", 0.25],
      ]),
    );
  });

  it("gives an area named by a subject's short name that subject's share", () => {
    const oab: ExamStructure = blueprintStructure({
      subjects: [
        {
          ...subject("Estatuto da Advocacia e da OAB e Código de Ética e Disciplina da OAB", {
            questions: 8,
          }),
          shortName: "Ética Profissional",
        },
        subject("Filosofia do Direito", { questions: 2 }),
      ],
    });

    expect(
      getAreaShares({
        graph: graphOf(["Ética Profissional", "Filosofia do Direito"]),
        structure: oab,
      }),
    ).toStrictEqual(
      new Map([
        ["Ética Profissional", 0.8],
        ["Filosofia do Direito", 0.2],
      ]),
    );
  });

  it("gives a written test the latest edition counts no questions for an average share", () => {
    const counted: ExamStructure = {
      ...enem,
      pastQuestions: {
        checkedAt: "2026-10-06T23:33:30.244Z",
        edition: "2025",
        source: null,
        subjects: [
          { name: "Linguagens", questions: 45 },
          { name: "Ciências Humanas", questions: 45 },
          { name: "Ciências da Natureza", questions: 45 },
          { name: "Matemática", questions: 45 },
          { name: "Redação", questions: 0 },
        ],
      },
      subjects: enem.subjects.map((item) => ({ ...item, questions: null })),
    };

    const shares = getAreaShares({
      graph: graphOf(["Linguagens", "Matemática", "Redação"]),
      structure: counted,
    });

    expect(shares?.get("Redação")).toBe(shares?.get("Matemática"));
  });

  it("says nothing when the notice states few subjects' shares", () => {
    const unstated: ExamStructure = {
      ...enem,
      subjects: enem.subjects.map((item, index) => ({
        ...item,
        questions: index === 0 ? 45 : null,
      })),
    };

    expect(
      getAreaShares({
        graph: graphOf(["Linguagens", "Ciências Humanas", "Ciências da Natureza"]),
        structure: unstated,
      }),
    ).toBeNull();
  });
});

function task(points: number, subjects?: string[]) {
  return {
    count: 1,
    description: `Question worth ${points}`,
    lines: 30,
    points,
    ...(subjects && { subjects }),
  };
}

/** The written test is half of the score, and lessons on what it asks about win a fifth of it. */
function withWriting(tasks: ReturnType<typeof task>[]) {
  return exam({
    finalShares: [
      { parts: ["Objective"], share: 0.5 },
      { parts: ["Prova discursiva"], share: 0.5 },
    ],
    sections: [
      {
        day: null,
        kind: "written",
        minutes: 120,
        name: "Prova discursiva",
        questions: null,
        tasks,
      },
    ],
    subjects: [
      subject("Law", { group: "Objective", questions: 10 }),
      subject("Auditing", { group: "Objective", questions: 10 }),
      subject("Prova discursiva", { group: "Prova discursiva" }),
    ],
  });
}

describe(getLessonShares, () => {
  const plan = graphOf(["Law", "Auditing", "Prova discursiva"]);

  const graph: PlanGraph = {
    skills: plan.skills.map((skill) => ({ ...skill, outcome: skill.area === "Prova discursiva" })),
  };

  it("gives what a written test asks about part of its points, by what each question is worth", () => {
    const shares = getLessonShares({
      graph,
      structure: withWriting([task(30, ["Law"]), task(70, ["Auditing"])]),
    });

    expect([...(shares ?? [])].map(([area, share]) => [area, share.toFixed(2)])).toStrictEqual([
      ["Law", "0.28"],
      ["Auditing", "0.32"],
    ]);
  });

  it("gives none of them to a subject when the test asks for a text on any theme", () => {
    const shares = getLessonShares({ graph, structure: withWriting([task(100)]) });

    expect(shares).toStrictEqual(
      new Map([
        ["Law", 0.25],
        ["Auditing", 0.25],
      ]),
    );
  });
});

describe("a qualifying test in the plan", () => {
  const prelims: ExamStructure = blueprintStructure({
    mock: {
      scoring: {
        description: "",
        marking: [
          {
            citation,
            format: null,
            part: "General Studies",
            points: 2,
            questions: 100,
            wrongPoints: null,
          },
          { citation, format: null, part: "CSAT", points: 2.5, questions: 80, wrongPoints: null },
        ],
        method: "wrongCancelsRight",
        parts: [
          {
            citation,
            maxPoints: 200,
            minimum: null,
            name: "General Studies",
            qualifying: false,
            questions: 100,
          },
          {
            citation,
            maxPoints: 200,
            minimum: { unit: "percent", value: 33 },
            name: "CSAT",
            qualifying: true,
            questions: 80,
          },
        ],
      },
      sections: [],
    },
    subjects: [subject("General Studies", { questions: 100 }), subject("CSAT", { questions: 80 })],
  });

  const graph = graphOf(["General Studies", "CSAT"]);

  it("gives the area what passing takes, 33% of the half its points would have", () => {
    const shares = getAreaShares({ graph, structure: prelims });

    expect(shares?.get("CSAT")).toBeCloseTo(0.165);
    expect(shares?.get("General Studies")).toBeCloseTo(0.835);
  });

  it("counts it in the share of the exam the plan covers", () => {
    const shares = getExamSubjectShares({ graph, structure: prelims });

    expect(shares?.map((item) => item.areas)).toStrictEqual([["General Studies"], ["CSAT"]]);
    expect(shares?.[1]?.share).toBeCloseTo(0.165);
  });
});

describe(getSkillAreaShares, () => {
  it("gives each topic its area and that area's share", () => {
    const graph = graphOf(["Linguagens", "Matemática", "Matemática", "Estratégia de prova"]);

    expect(getSkillAreaShares({ graph, structure: enem })).toStrictEqual(
      new Map([
        ["skill-0", { area: "Linguagens", share: 0.25 }],
        ["skill-1", { area: "Matemática", share: 0.25 }],
        ["skill-2", { area: "Matemática", share: 0.25 }],
      ]),
    );
  });
});
