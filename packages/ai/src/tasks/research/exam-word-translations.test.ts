import { describe, expect, it } from "vitest";
import {
  findExamWordingProblems,
  formatExamWordLines,
  readExamWordTranslations,
} from "./exam-word-translations";

const lines = [
  { kind: "subject", text: "Алгебра" },
  { kind: "subject", text: "Геометрия" },
  { kind: "rule", text: "Минимальный балл: 27 из 100." },
];

function read(translations: { id: number; text: string }[]) {
  return readExamWordTranslations({ language: "en", lines, output: { translations } });
}

describe(readExamWordTranslations, () => {
  it("gives each line its wording by number, whatever order the answer comes in", () => {
    const { problems, words } = read([
      { id: 3, text: "  Minimum score: 27 out of 100. " },
      { id: 1, text: "Algebra" },
      { id: 2, text: "Geometry — plane" },
    ]);

    expect(problems).toStrictEqual([]);

    expect(words).toStrictEqual({
      Алгебра: "Algebra",
      Геометрия: "Geometry, plane",
      "Минимальный балл: 27 из 100.": "Minimum score: 27 out of 100.",
    });
  });

  it("names a line left out, written twice or left empty, and an entry for no line", () => {
    const { problems } = read([
      { id: 1, text: "Algebra" },
      { id: 1, text: "Algebra I" },
      { id: 2, text: " " },
      { id: 9, text: "Vectors" },
    ]);

    expect(problems).toStrictEqual([
      "Line 1 is translated more than once",
      "Line 2 has an empty translation",
      "Line 3 has no translation",
      "Translation 9 matches no line",
    ]);
  });

  it("refuses a rule that loses a number, while a name may drop one", () => {
    const { problems } = read([
      { id: 1, text: "Algebra" },
      { id: 2, text: "Geometry" },
      { id: 3, text: "Minimum score: 27." },
    ]);

    expect(problems).toStrictEqual(["Line 3 loses a number"]);
  });

  it("refuses two names of one kind that read the same", () => {
    const { problems } = read([
      { id: 1, text: "Mathematics" },
      { id: 2, text: "mathematics" },
      { id: 3, text: "Minimum score: 27 out of 100." },
    ]);

    expect(problems).toStrictEqual(["Lines 1 and 2 read the same"]);
  });

  it("refuses a rule that adds a number the notice doesn't give", () => {
    const { problems } = read([
      { id: 1, text: "Algebra" },
      { id: 2, text: "Geometry" },
      { id: 3, text: "Minimum score: 72 out of 100 (27 last year)." },
    ]);

    expect(problems).toStrictEqual(["Line 3 adds a number"]);
  });

  it("refuses lines copied back in the notice's alphabet", () => {
    const { problems } = read(lines.map((line, index) => ({ id: index + 1, text: line.text })));

    expect(problems).toStrictEqual([
      "Line 1 isn't in the learner's language",
      "Line 2 isn't in the learner's language",
      "Line 3 isn't in the learner's language",
      "Most ordinary lines came back unchanged",
    ]);
  });
});

describe(findExamWordingProblems, () => {
  const german = [
    { kind: "section", text: "Leseverstehen", translation: "Leseverstehen" },
    { kind: "section", text: "Schriftlicher Ausdruck", translation: "Schriftlicher Ausdruck" },
    {
      kind: "task",
      text: "Teil 1: Gemeinsam etwas planen",
      translation: "Teil 1: Gemeinsam etwas planen",
    },
    { kind: "rule", text: "Bestanden ab 60 Punkten.", translation: "Bestanden ab 60 Punkten." },
  ];

  it("refuses a batch copied back unchanged in the same alphabet", () => {
    expect(findExamWordingProblems({ language: "en", lines: german })).toStrictEqual([
      "Most ordinary lines came back unchanged",
    ]);
  });

  it("refuses a mostly copied batch across languages using the same script", () => {
    const portuguese = [
      { kind: "subject", text: "Matemática", translation: "Matemática" },
      { kind: "topic", text: "Interpretação de texto", translation: "Interpretação de texto" },
      { kind: "subject", text: "Língua Portuguesa", translation: "Portuguese language" },
    ];

    expect(findExamWordingProblems({ language: "en", lines: portuguese })).toStrictEqual([
      "Most ordinary lines came back unchanged",
    ]);
  });

  it("allows names, acronyms and a few lines that read the same in both languages", () => {
    const translated = [
      { kind: "examName", text: "Goethe-Zertifikat B1", translation: "Goethe-Zertifikat B1" },
      { kind: "group", text: "DELF", translation: "DELF" },
      { kind: "subject", text: "Mathematik", translation: "Mathematics" },
      { kind: "section", text: "Hören", translation: "Listening" },
      { kind: "rule", text: "Bestanden ab 60 Punkten.", translation: "Pass from 60 points." },
    ];

    expect(findExamWordingProblems({ language: "en", lines: translated })).toStrictEqual([]);
  });

  it("allows Latin acronyms in a language written in another alphabet", () => {
    const japanese = [
      {
        kind: "examName",
        text: "Exame Nacional do Ensino Médio",
        translation: "ENEM（全国高校教育試験）",
      },
      { kind: "subject", text: "Matemática", translation: "数学" },
    ];

    expect(findExamWordingProblems({ language: "ja", lines: japanese })).toStrictEqual([]);
  });

  it("keeps the tested language's official word beside its translation on a certificate", () => {
    const certificate = [
      { kind: "award", text: "Сдано", translation: 'Pass ("Сдано")' },
      { kind: "subject", text: "Грамматика", translation: "Grammar" },
    ];

    expect(
      findExamWordingProblems({ language: "en", lines: certificate, testedLanguage: "ru" }),
    ).toStrictEqual([]);

    expect(findExamWordingProblems({ language: "en", lines: certificate })).toStrictEqual([
      "Line 1 isn't in the learner's language",
    ]);
  });
});

describe(formatExamWordLines, () => {
  it("numbers each line with its kind, and notes what a written section asks after its name", () => {
    expect(
      formatExamWordLines([
        { kind: "part", text: "Часть 1" },
        { asks: ["Задача с\nразвёрнутым ответом", "Эссе"], kind: "section", text: "Часть  2" },
      ]),
    ).toBe("1. [part] Часть 1\n2. [section] Часть 2 (asks: Задача с развёрнутым ответом; Эссе)");
  });
});
