import { describe, expect, it } from "vitest";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { type MockResult } from "../mocks/mock-contract";
import { getExamTotal, getMockScoring, getScoreNotes } from "./mock-scoring";

function scoredBy(method: NonNullable<ExamStructure["mock"]>["scoring"]["method"]): ExamStructure {
  return {
    formats: [],
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: { description: "", method },
      sections: [],
      timeLimitMinutes: null,
      totalQuestions: null,
    },
    rules: [],
    subjects: [],
  };
}

function exam(name: string) {
  return { blueprint: { identityKey: name.toLowerCase(), name }, goal: null };
}

describe(getMockScoring, () => {
  it("scores ENEM's mocks with item response theory on its own scale", () => {
    expect(getMockScoring({ ...exam("ENEM"), structure: scoredBy("itemResponseTheory") })).toBe(
      "irt",
    );
  });

  it("counts right answers for every other exam scored with item response theory", () => {
    for (const name of ["Saber 11", "SAT"]) {
      expect(getMockScoring({ ...exam(name), structure: scoredBy("itemResponseTheory") })).toBe(
        "raw",
      );
    }
  });

  it("scores net where a wrong answer costs points, and right answers otherwise", () => {
    expect(getMockScoring({ ...exam("Cebraspe"), structure: scoredBy("wrongCancelsRight") })).toBe(
      "net",
    );

    expect(getMockScoring({ ...exam("OAB"), structure: scoredBy("raw") })).toBe("raw");
    expect(getMockScoring({ ...exam("Unicamp"), structure: scoredBy("scaled") })).toBe("raw");
    expect(getMockScoring({ ...exam("Class test"), structure: null })).toBe("raw");
  });
});

const NAMES = { blueprint: null, goal: { title: "Exam" } };

describe(getScoreNotes, () => {
  it("puts the right answers on the notice's scale where it publishes the map, else says the range", () => {
    const exani = scoredBy("scaled");

    const scaled = (fromPercent: { base: number; perPercent: number } | null) => ({
      ...exani,
      mock: exani.mock && {
        ...exani.mock,
        scoring: {
          description: "Índice Ceneval de 700 a 1300",
          method: "scaled" as const,
          scale: {
            fromPercent,
            max: 1300,
            min: 700,
            name: "Índice Ceneval",
            passScore: 1000,
            step: 1,
          },
        },
      },
    });

    const scale = { max: 1300, min: 700, name: "Índice Ceneval", passScore: 1000 };

    expect(
      getScoreNotes({
        ...NAMES,
        marked: false,
        scoring: "raw",
        structure: scaled({ base: 700, perPercent: 6 }),
        total: { combined: false, high: 62, low: 62, max: 100 },
        year: null,
      }),
    ).toStrictEqual({
      counts: "rightAnswers",
      noticeScoring: null,
      relative: false,
      scale: { ...scale, score: 1072 },
    });

    expect(
      getScoreNotes({
        ...NAMES,
        marked: false,
        scoring: "raw",
        structure: scaled(null),
        total: { combined: false, high: 62, low: 62, max: 100 },
        year: null,
      }),
    ).toStrictEqual({
      counts: "rightAnswers",
      noticeScoring: null,
      relative: false,
      scale: { ...scale, score: null },
    });

    expect(
      getScoreNotes({
        blueprint: { identityKey: "sat", name: "SAT" },
        goal: null,
        marked: false,
        scoring: "raw",
        structure: scoredBy("scaled"),
        total: { combined: false, high: 75, low: 75, max: 100 },
        year: null,
      }).scale,
    ).toStrictEqual({ max: 1600, min: 400, name: null, passScore: null, score: 1300 });
  });

  it("says the mock counts raw points where the notice states them and converts them to a scale", () => {
    const ege = scoredBy("scaled");

    const structure = {
      ...ege,
      mock: ege.mock && {
        ...ege.mock,
        scoring: {
          description: "Первичные баллы переводятся в тестовые",
          method: "scaled" as const,
          scale: { fromPercent: null, max: 100, min: 0, name: null, passScore: null, step: null },
        },
      },
    };

    expect(
      getScoreNotes({
        ...NAMES,
        marked: true,
        scoring: "raw",
        structure,
        total: { combined: false, high: 60, low: 60, max: 100 },
        year: null,
      }).counts,
    ).toBe("rawPoints");

    expect(
      getScoreNotes({
        ...NAMES,
        marked: true,
        scoring: "raw",
        structure: ege,
        total: { combined: false, high: 60, low: 60, max: 100 },
        year: null,
      }),
    ).toStrictEqual({ counts: "points", noticeScoring: null, relative: false, scale: null });
  });
});

function result(overrides: Partial<MockResult>): MockResult {
  return {
    areas: [],
    blank: 0,
    calibration: null,
    coherence: null,
    correct: 8,
    irt: null,
    minutesUsed: 60,
    net: null,
    plannedMinutes: 60,
    points: null,
    preparation: null,
    previous: null,
    scoring: "raw",
    topics: [],
    total: 20,
    unansweredAtTimeout: 0,
    ...overrides,
  };
}

const CITATION = { passage: "", sourceId: "notice" };

const POINTS = {
  asked: 28,
  earned: 16,
  max: 28,
  met: null,
  minimum: null,
  parts: [],
  projected: null,
  short: null,
  unjudged: [],
};

function writtenPart(range: { high: number; low: number } | null) {
  return { max: 17, minimum: null, name: "Часть 2", range, standing: null, tasks: [] };
}

describe(getExamTotal, () => {
  it("takes the share of the points, not of the right answers", () => {
    expect(
      getExamTotal({
        leftOut: [],
        result: result({ points: POINTS }),
        structure: null,
        wholeExam: true,
      }),
    ).toMatchObject({ high: 16, low: 16, max: 28 });
  });

  it("adds the written part's estimate to convert the whole exam's points", () => {
    const points = { ...POINTS, written: [writtenPart({ high: 12, low: 8 })] };

    const total = getExamTotal({
      leftOut: [],
      result: result({ points }),
      structure: null,
      wholeExam: true,
    });

    const raw = { high: 28, low: 24, max: 45 };
    const input = { ...NAMES, marked: true, scoring: "raw" as const, total, year: 2027 };

    expect(getScoreNotes({ ...input, structure: scoredBy("raw") }).total).toStrictEqual(raw);

    const scaled = scoredBy("scaled");

    const scores = [
      0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64, 66,
      68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 80, 82, 84, 86, 88, 90, 92, 94, 96, 98, 100,
    ];

    const scale = { fromPercent: null, max: 100, min: 0, name: null, passScore: 36, step: 1 };
    const mock = scaled.mock!;

    const withTable = (table?: {
      citations: (typeof CITATION)[];
      scores: number[];
      year: number;
    }) => ({
      ...scaled,
      mock: { ...mock, scoring: { ...mock.scoring, scale: { ...scale, table } } },
    });

    const table = { citations: [CITATION], scores, year: 2027 };

    expect(getScoreNotes({ ...input, structure: withTable(table) })).toMatchObject({
      scale: { passScore: 36, range: { high: 72, low: 68 }, score: 70 },
      total: raw,
    });

    for (const structure of [
      withTable(),
      withTable({ ...table, year: 2026 }),
      withTable({ ...table, scores: scores.slice(0, -1) }),
    ]) {
      expect(getScoreNotes({ ...input, structure })).toMatchObject({
        scale: { score: null },
        total: raw,
      });
    }
  });

  it("adds the displayed whole marks for a projected objective test and scaled written estimates", () => {
    const points = {
      ...POINTS,
      asked: 15,
      earned: 7,
      projected: 13.066667,
      written: [writtenPart({ high: 11.9, low: 8.2 })],
    };

    expect(
      getExamTotal({ leftOut: [], result: result({ points }), structure: null, wholeExam: true }),
    ).toStrictEqual({ combined: true, high: 25, low: 21, max: 45 });
  });

  it("converts nothing while the written part has no estimate yet", () => {
    const points = { ...POINTS, written: [writtenPart(null)] };

    expect(
      getExamTotal({ leftOut: [], result: result({ points }), structure: null, wholeExam: true }),
    ).toBeNull();
  });

  it("converts nothing from a mock that left out a part the scale counts", () => {
    const leftOut = [{ name: "Часть 2", part: "writtenInFull" as const }];

    expect(
      getExamTotal({
        leftOut,
        result: result({ points: POINTS }),
        structure: null,
        wholeExam: true,
      }),
    ).toBeNull();

    expect(
      getExamTotal({
        leftOut: [],
        result: result({ points: POINTS }),
        structure: null,
        wholeExam: false,
      }),
    ).toBeNull();
  });

  it("projects a shorter mock's points onto the whole test", () => {
    const points = { ...POINTS, asked: 14, earned: 7, projected: 14 };

    expect(
      getExamTotal({ leftOut: [], result: result({ points }), structure: null, wholeExam: true }),
    ).toMatchObject({ high: 14, low: 14, max: 28 });
  });

  it("converts nothing from part of a test it can't project", () => {
    const points = { ...POINTS, asked: 14, earned: 7 };

    expect(
      getExamTotal({ leftOut: [], result: result({ points }), structure: null, wholeExam: true }),
    ).toBeNull();
  });

  it("converts nothing where the notice weighs its parts in a final formula", () => {
    const scaledExam = scoredBy("scaled");

    const structure = {
      ...scaledExam,
      mock: scaledExam.mock && {
        ...scaledExam.mock,
        scoring: {
          ...scaledExam.mock.scoring,
          finalShares: [
            { citation: CITATION, parts: ["Objective"], share: 2 / 3 },
            { citation: CITATION, parts: ["Written"], share: 1 / 3 },
          ],
        },
      },
    };

    expect(
      getExamTotal({ leftOut: [], result: result({ points: POINTS }), structure, wholeExam: true }),
    ).toBeNull();
  });

  it("leaves a qualifying written part out of the converted total", () => {
    const scaledExam = scoredBy("scaled");

    const structure = {
      ...scaledExam,
      mock: scaledExam.mock && {
        ...scaledExam.mock,
        scoring: {
          ...scaledExam.mock.scoring,
          parts: [
            {
              citation: CITATION,
              maxPoints: 17,
              minimum: null,
              name: "Часть 2",
              qualifying: true,
              questions: null,
            },
          ],
        },
      },
    };

    const points = { ...POINTS, written: [writtenPart({ high: 12, low: 8 })] };

    expect(
      getExamTotal({ leftOut: [], result: result({ points }), structure, wholeExam: true }),
    ).toMatchObject({ high: 16, low: 16, max: 28 });
  });

  it("keeps the right answers' share where the mock counts no points", () => {
    expect(
      getExamTotal({ leftOut: [], result: result({}), structure: null, wholeExam: true }),
    ).toMatchObject({ high: 8, low: 8, max: 20 });
  });
});
