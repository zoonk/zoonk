import { describe, expect, it } from "vitest";
import reading from "../../exams/choices/_test-utils/cgu-2026-structure.json";
import { scopeExamStructure } from "../../exams/choices/exam-scope";
import { buildExamMap } from "../../exams/map/exam-map";
import { getAreaShares } from "../../plans/_utils/exam-subject-shares";
import { cacdStructure } from "./_test-utils/cacd-structure";
import { exam, part, subject } from "./_test-utils/exam-structure";
import { type ExamStructure, examStructureSchema } from "./blueprint-contract";
import { listPlanShares, listSubjectShares } from "./subject-shares";

const citation = { passage: "…", sourceId: "notice" };

function roundShare(share: number | null | undefined): number | null | undefined {
  return typeof share === "number" ? Number(share.toFixed(8)) : share;
}

function readShares(structure: ExamStructure) {
  const areas = structure.subjects.map(({ name }) => name);

  const graph = {
    skills: areas.map((area) => ({
      area,
      lessons: 1,
      name: area,
      round: 0,
      skillId: area,
      weight: 1,
    })),
  };

  const shares = getAreaShares({ graph, structure });
  const map = buildExamMap({ examName: "Exam", frequency: [], skills: [], structure });

  return {
    areas: areas.map((area) => roundShare(shares?.get(area))),
    map: areas.map((area) => roundShare(map.subjects.find(({ name }) => name === area)?.share)),
    plan: listPlanShares(structure).map((share) => roundShare(share)),
    score: listSubjectShares(structure).map((share) => roundShare(share)),
  };
}

function expectedShares(score: number[], plan = score) {
  return {
    areas: plan.map((share) => roundShare(share)),
    map: score.map((share) => roundShare(share)),
    plan: plan.map((share) => roundShare(share)),
    score: score.map((share) => roundShare(share)),
  };
}

const p1OnlyThenShared = [
  { parts: ["P1"], share: 0.4 },
  { parts: ["P2"], share: 0.6 },
];

describe("a scaled score whose notice gives one test points and the others only questions", () => {
  it.each([
    { grouped: false, name: "papers named like their subjects" },
    { grouped: true, name: "subjects grouped under a paper" },
  ])("never adds an essay's 1,000 points to 45 questions: $name", ({ grouped }) => {
    const paper = grouped ? { group: "Paper 1" } : {};

    const structure = exam({
      method: "itemResponseTheory",
      parts: [
        ...(grouped ? [part("Paper 1", 90)] : [part("Languages", 45), part("Mathematics", 45)]),
        part("Essay", null, 1000),
      ],
      sections: [
        { day: 1, kind: "objective", minutes: 330, name: "Day 1", questions: 90 },
        { day: 1, kind: "written", minutes: null, name: "Essay", questions: null },
      ] as never,
      subjects: [
        subject("Languages", { questions: 45, ...paper }),
        subject("Mathematics", { questions: 45, ...paper }),
        subject("Essay"),
      ],
    });

    expect(listSubjectShares(structure)).toStrictEqual([null, null, null]);
  });

  it("splits the score by questions when none has points", () => {
    const structure = exam({
      parts: [part("Languages", 45), part("Mathematics", 15)],
      subjects: [
        subject("Languages", { questions: 45 }),
        subject("Mathematics", { questions: 15 }),
      ],
    });

    expect(listSubjectShares(structure)).toStrictEqual([0.75, 0.25]);
  });
});

describe("subjects tested in multiple counted parts", () => {
  it("adds both parts' shares to the subject they both test", () => {
    const structure = exam({
      finalShares: p1OnlyThenShared,
      subjects: [subject("A", { group: "P1", otherGroups: ["P2"] }), subject("B", { group: "P2" })],
    });

    expect(readShares(structure)).toStrictEqual(expectedShares([0.7, 0.3]));
  });

  it("uses each part's own points, including where the questions field lives", () => {
    const structure = exam({
      finalShares: [
        { parts: ["P1"], share: 0.5 },
        { parts: ["P2"], share: 0.5 },
      ],
      parts: [part("P1", 2, 10), part("P2", 2, 10)],
      subjects: [
        subject("A", {
          group: "P1",
          otherGroups: ["P2"],
          partNumbers: [{ citation, maxPoints: 8, part: "P1", questions: null }],
          questions: 1,
        }),
        subject("B", {
          group: "P1",
          otherGroups: ["P2"],
          partNumbers: [{ citation, maxPoints: 2, part: "P1", questions: null }],
          questions: 1,
        }),
      ],
    });

    expect(readShares(structure)).toStrictEqual(expectedShares([0.65, 0.35]));
  });

  it("reserves a stated weight only after accounting for the subject's whole first term", () => {
    const structure = exam({
      finalShares: p1OnlyThenShared,
      subjects: [
        subject("A", { group: "P1", otherGroups: ["P2"], weight: 0.7 }),
        subject("B", { group: "P2" }),
      ],
    });

    expect(readShares(structure)).toStrictEqual(expectedShares([0.7, 0.3]));
  });

  it("keeps the formula when a weight conflicts with an already fixed contribution", () => {
    const structure = exam({
      finalShares: p1OnlyThenShared,
      subjects: [
        subject("A", { group: "P1", otherGroups: ["P2"], weight: 0.2 }),
        subject("B", { group: "P2" }),
      ],
    });

    expect(readShares(structure)).toStrictEqual(expectedShares([0.7, 0.3]));
  });

  it("keeps a subject's counted place when its own named test only qualifies", () => {
    const structure = exam({
      finalShares: [{ parts: ["P2"], share: 1 }],
      parts: [{ ...part("A", 5, 5), qualifying: true }],
      subjects: [subject("A", { group: "P1", otherGroups: ["P2"] }), subject("B", { group: "P2" })],
    });

    expect(readShares(structure)).toStrictEqual(expectedShares([0.5, 0.5]));
  });

  it("splits a single term across the places it names", () => {
    const structure = exam({
      finalShares: [{ parts: ["P1", "P2"], share: 1 }],
      subjects: [subject("A", { group: "P1", otherGroups: ["P2"] }), subject("B", { group: "P2" })],
    });

    const shares = [2 / 3, 1 / 3];

    expect(readShares(structure)).toStrictEqual(expectedShares(shares));
  });

  it("reserves a stated weight after accounting for a first term split by known points", () => {
    const structure = exam({
      finalShares: p1OnlyThenShared,
      subjects: [
        subject("A", {
          group: "P1",
          otherGroups: ["P2"],
          partNumbers: [{ citation, maxPoints: 30, part: "P1", questions: null }],
          weight: 0.5,
        }),
        subject("C", {
          group: "P1",
          partNumbers: [{ citation, maxPoints: 10, part: "P1", questions: null }],
        }),
        subject("B", { group: "P2" }),
      ],
    });

    expect(readShares(structure)).toStrictEqual(expectedShares([0.5, 0.1, 0.4]));
  });

  it("keeps a stated weight over each part's count split evenly between its subjects", () => {
    const structure = exam({
      finalShares: [
        { parts: ["P1"], share: 0.5 },
        { parts: ["P2"], share: 0.5 },
      ],
      parts: [part("P1", 100, 100), part("P2", 100, 100)],
      subjects: [
        subject("A", { group: "P1", otherGroups: ["P2"], weight: 0.4 }),
        subject("B", { group: "P1", otherGroups: ["P2"] }),
      ],
    });

    expect(readShares(structure)).toStrictEqual(expectedShares([0.4, 0.6]));
  });
});

describe("subjects counted inside another", () => {
  it("gives a nested subject its weighted parent's share by points", () => {
    const structure = exam({
      finalShares: [],
      subjects: [
        subject("Languages", { questions: 45, weight: 0.5 }),
        subject("English", { partOf: "Languages", questions: 5 }),
        subject("Maths", { questions: 45, weight: 0.5 }),
      ],
    });

    expect(readShares(structure)).toStrictEqual(expectedShares([0.5, 0.5 * (5 / 45), 0.5]));
  });

  it("keeps a nested subject out of a part its parent sits in but it doesn't", () => {
    const structure = exam({
      finalShares: [
        { parts: ["P1"], share: 0.5 },
        { parts: ["P2"], share: 0.5 },
      ],
      subjects: [
        subject("Languages", { group: "P1", otherGroups: ["P2"], questions: 20 }),
        subject("English", { group: "P1", partOf: "Languages", questions: 5 }),
      ],
    });

    expect(readShares(structure).score).toStrictEqual([1, 0.125]);
  });
});

const FIRST = "Prova de Conhecimentos Gerais";
const SECOND = "Prova de Conhecimentos Específicos e Redação";

function unesp(stated: boolean): ExamStructure {
  return exam({
    finalShares: [
      { parts: [FIRST], share: 0.5 },
      { parts: [SECOND], share: 0.5 },
    ],
    marking: [
      { citation, format: null, part: SECOND, points: 2, questions: 36, wrongPoints: null },
    ],
    parts: [part(FIRST, 90, 90), part(SECOND, 36, 100)],
    sections: [
      { day: 1, kind: "objective", minutes: 300, name: FIRST, questions: 90 },
      { day: 2, kind: "written", minutes: 300, name: SECOND, questions: 36 },
    ],
    subjects: [
      ...["Linguagens", "Ciências Humanas", "Ciências da Natureza", "Matemática"].map((name) =>
        subject(name, {
          group: FIRST,
          otherGroups: [SECOND],
          ...(stated && { partNumbers: [{ citation, maxPoints: 18, part: SECOND, questions: 9 }] }),
        }),
      ),
      subject("Redação", {
        group: SECOND,
        ...(stated && {
          partNumbers: [{ citation, maxPoints: 28, part: SECOND, questions: null }],
        }),
      }),
    ],
  });
}

describe("Unesp's two counted phases", () => {
  it.each([false, true])(
    "gives the essay 14 percent of the result, with stated numbers: %s",
    (stated) => {
      const structure = unesp(stated);
      const shares = [0.215, 0.215, 0.215, 0.215, 0.14];

      const map = buildExamMap({ examName: "Unesp", frequency: [], skills: [], structure });

      expect(readShares(structure)).toStrictEqual(expectedShares(shares));
      expect(map.subjects[0]).toMatchObject({ group: `${FIRST} · ${SECOND}`, questions: null });
    },
  );

  it("uses the marking and remaining points in phase two without per-subject numbers", () => {
    const structure = scopeExamStructure({ examSubjects: [SECOND], structure: unesp(false) });
    const shares = [0.18, 0.18, 0.18, 0.18, 0.28];

    expect(readShares(structure)).toStrictEqual(expectedShares(shares));
  });

  it("keeps only phase two's questions and points in a plan scoped to phase two", () => {
    const blueprint = unesp(true);
    blueprint.subjects[0] = subject("Linguagens", { ...blueprint.subjects[0], questions: 22 });

    const structure = scopeExamStructure({ examSubjects: [SECOND], structure: blueprint });
    const shares = [0.18, 0.18, 0.18, 0.18, 0.28];

    const map = buildExamMap({ examName: "Unesp", frequency: [], skills: [], structure });
    const first = scopeExamStructure({ examSubjects: [FIRST], structure: blueprint });

    expect(readShares(structure)).toStrictEqual(expectedShares(shares));
    expect(map.subjects[0]).toMatchObject({ group: SECOND, questions: 9 });

    expect(first.subjects[0]).toMatchObject({ group: FIRST, questions: 22 });
    expect(first.subjects[0]?.partNumbers).toBeUndefined();
  });

  it("adds the stated counts on a single map row", () => {
    const structure = unesp(true);
    structure.subjects[0] = subject("Linguagens", { ...structure.subjects[0], questions: 22 });
    const map = buildExamMap({ examName: "Unesp", frequency: [], skills: [], structure });

    expect(map.subjects.filter(({ name }) => name === "Linguagens")).toMatchObject([
      { group: `${FIRST} · ${SECOND}`, questions: 31 },
    ]);
  });
});

describe("existing exam shares", () => {
  it("keeps the CACD written tests and qualifying history at their current shares", () => {
    const structure = cacdStructure();

    const score = structure.subjects.map(({ name }) => (name === "História Mundial" ? 0 : 0.125));

    const plan = structure.subjects.map(({ name }) =>
      name === "História Mundial" ? 0.0625 : 0.1171875,
    );

    expect(readShares(structure)).toStrictEqual(expectedShares(score, plan));
  });

  it("keeps CGU's P1, P2, specialty options and written test at their current shares", () => {
    const structure = examStructureSchema.parse(reading);

    const shares = [
      ...Array.from({ length: 4 }, () => 5 / 260),
      ...Array.from({ length: 5 }, () => 4 / 260),
      ...Array.from({ length: 4 }, () => 90 / 260),
      0.5,
    ];

    const map = buildExamMap({ examName: "CGU", frequency: [], skills: [], structure });

    expect(readShares(structure)).toStrictEqual(expectedShares(shares));

    expect(map.subjects.slice(0, 9).map(({ questions }) => questions)).toStrictEqual(
      Array.from({ length: 9 }, () => null),
    );
  });
});
