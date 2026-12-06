import { describe, expect, it } from "vitest";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { type MockResult } from "../mocks/mock-contract";
import { getMockScoring, getScaleShare, getScoreNotes } from "./mock-scoring";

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
  it("says when the real result depends on everyone in the sitting", () => {
    const structure = scoredBy("scaled");

    const relative = structure.mock && {
      ...structure.mock,
      scoring: {
        description: "Nota padronizada: 500 + 100z",
        method: "scaled" as const,
        relative: true,
      },
    };

    expect(
      getScoreNotes({
        ...NAMES,
        marked: false,
        scoring: "raw",
        share: null,
        structure: { ...structure, mock: relative },
      }),
    ).toStrictEqual({
      counts: "rightAnswers",
      noticeScoring: "Nota padronizada: 500 + 100z",
      relative: true,
      scale: null,
    });
  });

  it("gives the notice's own sentence where a mock can't score the exam its way", () => {
    const saber = scoredBy("itemResponseTheory");

    const described = saber.mock && {
      ...saber.mock,
      scoring: {
        description: "Puntaje de 0 a 100 por prueba con TRI",
        method: "itemResponseTheory" as const,
      },
    };

    expect(
      getScoreNotes({
        ...NAMES,
        marked: false,
        scoring: "raw",
        share: 0.5,
        structure: { ...saber, mock: described },
      }),
    ).toStrictEqual({
      counts: "rightAnswers",
      noticeScoring: "Puntaje de 0 a 100 por prueba con TRI",
      relative: false,
      scale: null,
    });

    expect(
      getScoreNotes({
        ...NAMES,
        marked: false,
        scoring: "irt",
        share: 0.5,
        structure: { ...saber, mock: described },
      }),
    ).toStrictEqual({ counts: "rightAnswers", noticeScoring: null, relative: false, scale: null });

    expect(
      getScoreNotes({
        ...NAMES,
        marked: false,
        scoring: "net",
        share: 0.5,
        structure: scoredBy("wrongCancelsRight"),
      }),
    ).toStrictEqual({ counts: "rightAnswers", noticeScoring: null, relative: false, scale: null });
  });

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
        share: 0.62,
        structure: scaled({ base: 700, perPercent: 6 }),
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
        share: 0.62,
        structure: scaled(null),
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
        share: 0.75,
        structure: scoredBy("scaled"),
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
      getScoreNotes({ ...NAMES, marked: true, scoring: "raw", share: 0.6, structure }).counts,
    ).toBe("rawPoints");

    expect(
      getScoreNotes({ ...NAMES, marked: true, scoring: "raw", share: 0.6, structure: ege }),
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

describe(getScaleShare, () => {
  it("takes the share of the points, not of the right answers", () => {
    expect(
      getScaleShare({
        leftOut: [],
        result: result({ points: POINTS }),
        structure: null,
        wholeExam: true,
      }),
    ).toBe(16 / 28);
  });

  it("adds the written part's estimate to convert the whole exam's points", () => {
    const points = { ...POINTS, written: [writtenPart({ high: 12, low: 8 })] };

    expect(
      getScaleShare({ leftOut: [], result: result({ points }), structure: null, wholeExam: true }),
    ).toBe(26 / 45);
  });

  it("converts nothing while the written part has no estimate yet", () => {
    const points = { ...POINTS, written: [writtenPart(null)] };

    expect(
      getScaleShare({ leftOut: [], result: result({ points }), structure: null, wholeExam: true }),
    ).toBeNull();
  });

  it("converts nothing from a mock that left out a part the scale counts", () => {
    const leftOut = [{ name: "Часть 2", part: "writtenInFull" as const }];

    expect(
      getScaleShare({
        leftOut,
        result: result({ points: POINTS }),
        structure: null,
        wholeExam: true,
      }),
    ).toBeNull();

    expect(
      getScaleShare({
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
      getScaleShare({ leftOut: [], result: result({ points }), structure: null, wholeExam: true }),
    ).toBe(0.5);
  });

  it("converts nothing from part of a test it can't project", () => {
    const points = { ...POINTS, asked: 14, earned: 7 };

    expect(
      getScaleShare({ leftOut: [], result: result({ points }), structure: null, wholeExam: true }),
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
      getScaleShare({
        leftOut: [],
        result: result({ points: POINTS }),
        structure,
        wholeExam: true,
      }),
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
      getScaleShare({ leftOut: [], result: result({ points }), structure, wholeExam: true }),
    ).toBe(16 / 28);
  });

  it("keeps the right answers' share where the mock counts no points", () => {
    expect(
      getScaleShare({ leftOut: [], result: result({}), structure: null, wholeExam: true }),
    ).toBe(0.4);
  });
});
