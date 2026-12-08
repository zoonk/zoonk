import { describe, expect, it } from "vitest";
import { EGE, EGE_WORDS } from "./_test-utils/ege-exam";
import { changedWordingProblems } from "./exam-word-problems";

function findExamWordProblems({
  exam,
  words,
}: {
  exam: typeof EGE;
  words: Record<string, string>;
}) {
  return changedWordingProblems({ after: words, before: {}, exam, language: "en" });
}

describe(changedWordingProblems, () => {
  it("finds nothing wrong with a wording that keeps every name apart", () => {
    expect(findExamWordProblems({ exam: EGE, words: EGE_WORDS })).toStrictEqual([]);
    expect(findExamWordProblems({ exam: EGE, words: {} })).toStrictEqual([]);
  });

  it("names two subjects a wording would make one", () => {
    const problems = findExamWordProblems({
      exam: EGE,
      words: { ...EGE_WORDS, Геометрия: "algebra" },
    });

    expect(problems).toContain('Subjects "Алгебра" and "Геометрия" are both written "Algebra"');
  });

  it("names two topics of one subject a wording would make one, but not of two subjects", () => {
    const merged = findExamWordProblems({
      exam: EGE,
      words: { ...EGE_WORDS, "Квадратные уравнения": "Logarithms" },
    });

    expect(merged).toStrictEqual([
      'In "Алгебра", topics "Квадратные уравнения" and "Логарифмы" are both written "Logarithms"',
    ]);

    expect(
      findExamWordProblems({ exam: EGE, words: { ...EGE_WORDS, Векторы: "Quadratic equations" } }),
    ).toStrictEqual([]);
  });

  it("rejects a section whose localized name no longer matches its subject", () => {
    const [section] = EGE.structure.mock!.sections;

    const exam = {
      ...EGE,
      structure: {
        ...EGE.structure,
        mock: { ...EGE.structure.mock!, sections: [{ ...section!, name: "Алгебра — тест" }] },
      },
    };

    expect(
      findExamWordProblems({ exam, words: { ...EGE_WORDS, "Алгебра — тест": "Geometry test" } }),
    ).toContain('Section "Алгебра — тест" no longer matches its subject');
  });

  it("names a subject whose short name would also find another subject", () => {
    const problems = findExamWordProblems({
      exam: EGE,
      words: { ...EGE_WORDS, Геометрия: "Alg." },
    });

    expect(problems).toStrictEqual(['Subject "Алгебра" is no longer the only one "Alg." names']);
  });
});
