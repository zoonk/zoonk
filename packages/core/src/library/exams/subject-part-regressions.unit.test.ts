import { describe, expect, it } from "vitest";
import { listExamChoiceViews } from "../../exams/choices/exam-choice-views";
import { buildExamMap } from "../../exams/map/exam-map";
import { planOptionMock } from "../../exams/mocks/mock-option-plan";
import { listMockOptions } from "../../exams/mocks/mock-options";
import { type MockCandidate } from "../../exams/mocks/mock-plan";
import { cacdStructure } from "./_test-utils/cacd-structure";
import { type ExamStructure, type ScoredPart } from "./blueprint-contract";
import { listPlanShares, listSubjectShares } from "./subject-shares";

type Subject = ExamStructure["subjects"][number];
type Mock = NonNullable<ExamStructure["mock"]>;

const citation = { passage: "…", sourceId: "notice" };

function subject(name: string, extra: Partial<Subject>): Subject {
  return { citation, name, questions: null, topics: [], weight: null, ...extra };
}

function part(name: string, questions: number | null, maxPoints: number | null): ScoredPart {
  return { citation, maxPoints, minimum: null, name, qualifying: false, questions };
}

function exam({
  finalShares,
  marking,
  parts,
  sections,
  subjects,
}: {
  finalShares?: { parts: string[]; share: number }[];
  marking?: Mock["scoring"]["marking"];
  parts: ScoredPart[];
  sections: Mock["sections"];
  subjects: Subject[];
}): ExamStructure {
  return {
    formats: [],
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: {
        description: "",
        ...(finalShares && { finalShares: finalShares.map((term) => ({ ...term, citation })) }),
        marking,
        method: "raw",
        parts,
      },
      sections,
      timeLimitMinutes: null,
      totalQuestions: null,
    },
    rules: [],
    subjects,
  };
}

function bank(area: string, count: number): MockCandidate[] {
  return Array.from({ length: count }, (_, index) => ({
    answered: false,
    area,
    difficulty: index,
    itemFormat: "multipleChoice",
    itemId: `${area}#${index}`,
    skillId: area,
  }));
}

const round = (shares: (number | null)[]) =>
  shares.map((share) => (share === null ? null : Number(share.toFixed(4))));

function askedBySubject({ day, structure }: { day: number | null; structure: ExamStructure }) {
  const names = structure.subjects.map(({ name }) => name);
  const candidates = names.flatMap((name) => bank(name, 120));

  const option = listMockOptions({ goalAreas: names, structure }).find(
    (item) => item.kind === "full" && item.day === day,
  );

  if (!option) {
    throw new Error("Expected a full mock option");
  }

  const plan = planOptionMock({ candidates, option, structure });
  const asked = plan.sections.flatMap(({ itemIds }) => itemIds.map((id) => id.split("#")[0] ?? ""));

  return {
    asked: Object.fromEntries<number>(
      [...Map.groupBy(asked, (name) => name)].map(([name, items]) => [name, items.length]),
    ),
    wanted: option.questions,
  };
}

function buildMap({ examName, structure }: { examName: string; structure: ExamStructure }) {
  return buildExamMap({ examName, frequency: [], skills: [], structure });
}

const LAW = ["Direito Constitucional", "Direito Administrativo", "Direito Civil", "Direito Penal"];

function objectiveAndWritten(home: "objective" | "written"): ExamStructure {
  const groups =
    home === "objective"
      ? { group: "Prova Objetiva", otherGroups: ["Provas Discursivas"] }
      : { group: "Provas Discursivas", otherGroups: ["Prova Objetiva"] };

  return exam({
    finalShares: [
      { parts: ["Prova Objetiva"], share: 0.4 },
      { parts: ["Provas Discursivas"], share: 0.6 },
    ],
    parts: [part("Prova Objetiva", 100, 100), part("Provas Discursivas", null, 400)],
    sections: [
      { day: 1, kind: "objective", minutes: 300, name: "Prova Objetiva", questions: 100 },
      ...LAW.map((name) => ({
        day: 2,
        kind: "written" as const,
        minutes: 240,
        name,
        questions: null,
      })),
    ],
    subjects: [
      ...LAW.map((name) => subject(name, groups)),
      subject("Língua Portuguesa", { group: "Prova Objetiva" }),
    ],
  });
}

describe("subjects in counted objective and written parts", () => {
  it("gives the same shares whether `group` is the objective paper or the written one", () => {
    const written = objectiveAndWritten("written");
    const objective = objectiveAndWritten("objective");

    const expected = [0.23, 0.23, 0.23, 0.23, 0.08];

    expect(buildMap({ examName: "Exam", structure: objective })).toStrictEqual(
      buildMap({ examName: "Exam", structure: written }),
    );

    for (const structure of [written, objective]) {
      const map = buildMap({ examName: "Exam", structure });

      expect(round(listSubjectShares(structure))).toStrictEqual(expected);
      expect(round(listPlanShares(structure))).toStrictEqual(expected);
      expect(round(map.subjects.map(({ share }) => share))).toStrictEqual(expected);
    }
  });

  it("asks every discipline in the objective mock in both orders", () => {
    const expected = {
      asked: Object.fromEntries([...LAW, "Língua Portuguesa"].map((name) => [name, 20])),
      wanted: 100,
    };

    expect(askedBySubject({ day: 1, structure: objectiveAndWritten("written") })).toStrictEqual(
      expected,
    );

    expect(askedBySubject({ day: 1, structure: objectiveAndWritten("objective") })).toStrictEqual(
      expected,
    );
  });

  it("keeps CACD's plan when a new reading writes the first phase as `group`", () => {
    const stored = cacdStructure();

    const reread: ExamStructure = {
      ...stored,
      subjects: stored.subjects.map((item) =>
        item.otherGroups
          ? { ...item, group: "Primeira Fase", otherGroups: ["Segunda Fase"] }
          : item,
      ),
    };

    expect(round(listPlanShares(reread))).toStrictEqual(round(listPlanShares(stored)));
    expect(round(listSubjectShares(reread))).toStrictEqual(round(listSubjectShares(stored)));

    expect(buildMap({ examName: "CACD", structure: reread })).toStrictEqual(
      buildMap({ examName: "CACD", structure: stored }),
    );

    expect(askedBySubject({ day: 1, structure: reread })).toStrictEqual(
      askedBySubject({ day: 1, structure: stored }),
    );

    expect(askedBySubject({ day: 1, structure: reread })).toStrictEqual({
      asked: Object.fromEntries(reread.subjects.slice(0, 8).map(({ name }) => [name, 30])),
      wanted: 240,
    });
  });

  it("places the pending language in the written phase of the CACD", () => {
    const structure = cacdStructure({ secondMaxPoints: 800 });
    const choice = listExamChoiceViews({ picks: { examChoices: [], examSubjects: [] }, structure });

    expect(choice).toMatchObject([
      { group: "Idioma adicional", section: "Segunda Fase", subjects: [] },
    ]);
  });
});

describe("three counted papers covering the same content", () => {
  it.each([false, true])("seats every paper, with a stated subject count: %s", (stated) => {
    const papers = ["Paper 1", "Paper 2", "Paper 3"];

    const structure = exam({
      finalShares: papers.map((name) => ({ parts: [name], share: 1 / 3 })),
      parts: papers.map((name, index) => part(name, stated && index === 1 ? 30 : null, 80)),
      sections: papers.map((name, index) => ({
        day: index + 1,
        kind: "objective" as const,
        minutes: 90,
        name,
        questions: 30,
      })),
      subjects: ["Number", "Algebra", "Geometry"].map((name, index) =>
        subject(name, {
          group: "Paper 1",
          otherGroups: ["Paper 2", "Paper 3"],
          ...(stated &&
            index === 0 && {
              partNumbers: [{ citation, maxPoints: null, part: "Paper 1", questions: 14 }],
              questions: 5,
            }),
        }),
      ),
    });

    const seated = [1, 2, 3].map((day) => {
      const { asked } = askedBySubject({ day, structure });
      return asked;
    });

    expect(seated).toStrictEqual([
      stated ? { Algebra: 8, Geometry: 8, Number: 14 } : { Algebra: 10, Geometry: 10, Number: 10 },
      { Algebra: 10, Geometry: 10, Number: 10 },
      { Algebra: 10, Geometry: 10, Number: 10 },
    ]);
  });
});

const FIRST = "Prova de Conhecimentos Gerais";
const SECOND = "Prova de Conhecimentos Específicos e Redação";

describe("Unesp’s counted phases", () => {
  it.each([true, false])(
    "prices questions when the essay's points are stated: %s",
    (statesEssayPoints) => {
      const structure = exam({
        finalShares: [
          { parts: [FIRST], share: 0.5 },
          { parts: [SECOND], share: 0.5 },
        ],
        parts: [
          part(FIRST, 90, 90),
          part(SECOND, 36, 100),
          ...(statesEssayPoints ? [part("Redação", null, 28)] : []),
        ],
        sections: [
          { day: 1, kind: "objective", minutes: 300, name: FIRST, questions: 90 },
          { day: 2, kind: "written", minutes: 270, name: SECOND, questions: 36 },
        ],
        subjects: [
          ...["Linguagens", "Ciências Humanas", "Ciências da Natureza", "Matemática"].map((name) =>
            subject(name, { group: FIRST, otherGroups: [SECOND] }),
          ),
          subject("Redação", { group: SECOND }),
        ],
      });

      const map = buildExamMap({ examName: "Unesp", frequency: [], skills: [], structure });

      const shares = statesEssayPoints
        ? [0.215, 0.215, 0.215, 0.215, 0.14]
        : [0.17, 0.17, 0.17, 0.17, 0.32];

      expect(round(listPlanShares(structure))).toStrictEqual(shares);
      expect(round(map.subjects.map(({ share }) => share))).toStrictEqual(shares);
    },
  );
});

describe("a subject with a minimum within one paper", () => {
  it("values the subject's questions as its block does", () => {
    const structure = exam({
      marking: [
        { citation, format: null, part: "P2", points: 2, questions: null, wrongPoints: null },
      ],
      parts: [
        part("P1", 40, 40),
        part("P2", 30, 60),
        { ...part("Direito", 10, null), minimum: { unit: "percent", value: 50 } },
      ],
      sections: [
        { day: null, kind: "objective", minutes: 240, name: "Prova Objetiva", questions: 70 },
      ],
      subjects: [
        subject("Português", { group: "P1", questions: 40 }),
        subject("Direito", { group: "P2", questions: 10 }),
        subject("Auditoria", { group: "P2", questions: 20 }),
      ],
    });

    expect(round(listPlanShares(structure))).toStrictEqual([0.4, 0.2, 0.4]);
  });
});
