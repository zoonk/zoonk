import { describe, expect, it } from "vitest";
import { EGE, EGE_PASS_MARK, EGE_WORDS } from "./_test-utils/ege-exam";
import {
  listExamWords,
  localizeExam,
  missingExamWords,
  needsExamWords,
  toExamWords,
} from "./exam-words";

function without(text: string) {
  return Object.fromEntries(Object.entries(EGE_WORDS).filter(([official]) => official !== text));
}

describe(listExamWords, () => {
  it("lists each text a learner can read once, with the kind it is first used as", () => {
    const list = listExamWords(EGE);

    expect(list.map(({ text }) => text).toSorted()).toStrictEqual(
      Object.keys(EGE_WORDS).toSorted(),
    );

    expect(list).toContainEqual({ kind: "examName", text: "ЕГЭ" });
    expect(list).toContainEqual({ kind: "subject", text: "Алгебра" });
    expect(list).toContainEqual({ kind: "topic", text: "Логарифмы" });
    expect(list).toContainEqual({ kind: "rule", text: EGE_PASS_MARK });
  });

  it("notes what a written section asks, though its name is first met as a scored part", () => {
    const mock = EGE.structure.mock;

    if (!mock) {
      throw new Error("The fixture has a mock");
    }

    const written = {
      ...EGE,
      structure: {
        ...EGE.structure,
        mock: {
          ...mock,
          scoring: {
            ...mock.scoring,
            parts: [
              ...(mock.scoring.parts ?? []),
              {
                citation: { passage: "", sourceId: "notice" },
                maxPoints: 22,
                minimum: null,
                name: "Часть 2",
                qualifying: false,
                questions: null,
              },
            ],
          },
          sections: [
            ...mock.sections,
            {
              day: 1,
              kind: "written" as const,
              minutes: 115,
              name: "Часть 2",
              questions: null,
              tasks: [
                { count: 6, description: "Задача с развёрнутым ответом", key: "long", points: 3 },
              ],
            },
          ],
        },
      },
    };

    const list = listExamWords(written);

    expect(list).toContainEqual({
      asks: ["Задача с развёрнутым ответом"],
      kind: "part",
      text: "Часть 2",
    });

    expect(list).toContainEqual({ kind: "part", text: "Часть 1" });
  });

  it("finds nothing more to write in an exam it already localized", () => {
    const localized = localizeExam(EGE, EGE_WORDS);
    const words = Object.fromEntries(Object.values(EGE_WORDS).map((text) => [text, text]));

    expect(missingExamWords({ list: listExamWords(localized), words })).toStrictEqual([]);
  });
});

describe(missingExamWords, () => {
  it("gives the texts that have no wording yet", () => {
    const missing = missingExamWords({ list: listExamWords(EGE), words: without("Векторы") });

    expect(missing).toStrictEqual([{ kind: "topic", text: "Векторы" }]);
  });
});

describe(localizeExam, () => {
  it("reads an estimated sitting in the learner's language too", () => {
    const edition = { ...EGE.edition, dates: [], expectedFrom: { dates: EGE.edition.dates } };
    const exam = localizeExam({ ...EGE, edition }, EGE_WORDS);

    expect(exam.edition.expectedFrom?.dates[0]?.label).toBe("Main day");
  });

  it("words the counted edition and its linked source title", () => {
    const pastQuestions = {
      checkedAt: "2026-10-10T00:00:00Z",
      edition: "Основной период 2026",
      source: { title: "Разбор экзамена", url: "https://example.com" },
      subjects: [],
    };

    const exam = { ...EGE, structure: { ...EGE.structure, pastQuestions } };
    const words = { "Основной период 2026": "Main sitting 2026", "Разбор экзамена": "Exam review" };

    expect(localizeExam(exam, words).structure.pastQuestions).toMatchObject({
      edition: "Main sitting 2026",
      source: { title: "Exam review" },
    });
  });

  it("writes a name the same way everywhere it is a key", () => {
    const exam = localizeExam(EGE, EGE_WORDS);
    const [algebra, geometry] = exam.structure.subjects;

    expect(exam).toMatchObject({ name: "EGE", officialName: "ЕГЭ", role: "Advanced Mathematics" });

    expect(algebra).toMatchObject({
      choiceGroup: "Elective subject",
      group: "Part 1",
      name: "Algebra",
      shortName: "Alg.",
      topicGroups: [{ name: "Equations", topics: ["Quadratic equations"] }],
      topics: ["Quadratic equations", "Logarithms"],
    });

    expect(geometry?.topics).toStrictEqual(["Logarithms", "Vectors"]);
    expect(exam.structure.choiceGroups).toStrictEqual([{ name: "Elective subject", take: 2 }]);
    expect(exam.structure.mock?.sections[0]).toMatchObject({ name: "Part 1", tools: "A ruler" });
    expect(exam.structure.mock?.scoring.parts?.[0]?.name).toBe("Part 1");
    expect(exam.edition.dates[0]?.label).toBe("Main day");

    expect(exam.topicFrequency[0]).toMatchObject({
      basis: "Papers from 2022 to 2026",
      subject: "Algebra",
      topic: "Logarithms",
    });
  });

  it("keeps what isn't text, and adds no field the documents left out", () => {
    const exam = localizeExam(EGE, EGE_WORDS);
    const [, geometry] = exam.structure.subjects;

    expect(geometry).toStrictEqual({
      citation: { passage: "", sourceId: "notice" },
      group: "Part 1",
      name: "Geometry",
      questions: 4,
      topics: ["Logarithms", "Vectors"],
      weight: null,
    });

    expect(exam.structure.mock?.order).toBeNull();
    expect(exam.edition.dates[0]).toMatchObject({ date: "2027-06-01", kind: "exam" });
  });

  it("shows a name with no wording as the documents word it, and leaves a sentence out", () => {
    const exam = localizeExam(EGE, { Геометрия: "Geometry" });
    const { mock, rules, subjects } = exam.structure;

    expect(subjects.map(({ name }) => name)).toStrictEqual(["Алгебра", "Geometry"]);
    expect(rules).toStrictEqual([]);
    expect(mock?.sections[0]).toMatchObject({ name: "Часть 1", tools: null });
    expect(mock?.scoring.description).toBe("");
    expect(exam.edition.dates[0]?.label).toBe("");
  });

  it("reads an exam whose documents are in the learner's language as it is", () => {
    expect(localizeExam(EGE, null)).toStrictEqual({ ...EGE, officialName: "ЕГЭ" });
  });
});

describe(needsExamWords, () => {
  it("is false for a learner who reads the documents' language, whatever the region", () => {
    expect(needsExamWords({ blueprintLanguage: "pt", language: "pt-BR" })).toBe(false);
    expect(needsExamWords({ blueprintLanguage: "ru", language: "en" })).toBe(true);
  });
});

describe(toExamWords, () => {
  it("keeps only texts that have a wording", () => {
    expect(toExamWords({ blank: " ", count: 3, name: "Name" })).toStrictEqual({ name: "Name" });
    expect(toExamWords(null)).toStrictEqual({});
    expect(toExamWords(["a"])).toStrictEqual({});
  });
});
