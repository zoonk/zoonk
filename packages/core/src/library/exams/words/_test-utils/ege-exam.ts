import { blueprintStructure } from "../../_test-utils/exam-structure";
import { EMPTY_BLUEPRINT_CONTENT } from "../../empty-blueprint-content";
import { type ExamText } from "../exam-text";

const citation = { passage: "", sourceId: "notice" };

export const EGE_PASS_MARK = "Минимальный балл: 27 из 100.";

/** A Russian state exam, small enough to read whole and wide enough to carry every kind of name. */
export const EGE: ExamText = {
  edition: {
    ...EMPTY_BLUEPRINT_CONTENT.edition,
    dates: [
      { citation, date: "2027-06-01", kind: "exam", label: "Основной день", startTime: null },
    ],
    questionCount: 27,
    year: 2027,
  },
  name: "ЕГЭ",
  role: "Профильная математика",
  structure: blueprintStructure({
    choiceGroups: [{ name: "Предмет по выбору", take: 2 }],
    formats: [{ citation, description: "Краткий ответ", kind: "shortAnswer", options: null }],
    mock: {
      scoring: {
        description: "Первичные баллы переводятся в тестовые.",
        method: "scaled",
        parts: [
          {
            citation,
            maxPoints: 12,
            minimum: null,
            name: "Часть 1",
            qualifying: false,
            questions: 12,
          },
        ],
      },
      sections: [
        {
          day: 1,
          kind: "objective",
          minutes: 235,
          name: "Часть 1",
          questions: 12,
          tools: "Линейка",
        },
      ],
      timeLimitMinutes: 235,
      totalQuestions: 19,
    },
    rules: [
      { citation, kind: "passMark", text: EGE_PASS_MARK },
      { citation, kind: "other", text: "Черновики не проверяются." },
    ],
    subjects: [
      {
        choiceGroup: "Предмет по выбору",
        citation,
        group: "Часть 1",
        name: "Алгебра",
        questions: 8,
        shortName: "Алг.",
        topicGroups: [{ name: "Уравнения", topics: ["Квадратные уравнения"] }],
        topics: ["Квадратные уравнения", "Логарифмы"],
        weight: null,
      },
      {
        citation,
        group: "Часть 1",
        name: "Геометрия",
        questions: 4,
        topics: ["Логарифмы", "Векторы"],
        weight: null,
      },
    ],
  }),
  topicFrequency: [
    {
      appearances: 5,
      basis: "Варианты 2022–2026",
      citation,
      level: "high",
      subject: "Алгебра",
      topic: "Логарифмы",
    },
  ],
};

export const EGE_WORDS = {
  [EGE_PASS_MARK]: "Minimum score: 27 out of 100.",
  "Алг.": "Alg.",
  Алгебра: "Algebra",
  "Варианты 2022–2026": "Papers from 2022 to 2026",
  Векторы: "Vectors",
  Геометрия: "Geometry",
  ЕГЭ: "EGE",
  "Квадратные уравнения": "Quadratic equations",
  "Краткий ответ": "Short answer",
  Линейка: "A ruler",
  Логарифмы: "Logarithms",
  "Основной день": "Main day",
  "Первичные баллы переводятся в тестовые.": "Raw points are converted to test scores.",
  "Предмет по выбору": "Elective subject",
  "Профильная математика": "Advanced Mathematics",
  Уравнения: "Equations",
  "Часть 1": "Part 1",
  "Черновики не проверяются.": "Drafts are not marked.",
};

export const EGE_ROW = {
  edition: EGE.edition,
  language: "ru",
  name: EGE.name,
  role: EGE.role,
  structure: EGE.structure,
  topicFrequency: EGE.topicFrequency,
};
