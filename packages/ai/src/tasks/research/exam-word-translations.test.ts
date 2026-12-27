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

  it("puts back a topic's syllabus number when its wording drops it", () => {
    const { words } = readExamWordTranslations({
      language: "ja",
      lines: [
        { kind: "topic", text: "3.2.3 Закон Ома для участка цепи" },
        { kind: "topic", text: "Кинематика" },
      ],
      output: {
        translations: [
          { id: 1, text: "回路の一部分に対するオームの法則" },
          { id: 2, text: "運動学" },
        ],
      },
    });

    expect(words).toStrictEqual({
      "3.2.3 Закон Ома для участка цепи": "3.2.3 回路の一部分に対するオームの法則",
      Кинематика: "運動学",
    });
  });

  it("leaves a topic's number alone when its wording already has it", () => {
    const { words } = readExamWordTranslations({
      language: "en",
      lines: [
        { kind: "topic", text: "3.2.3 Закон Ома" },
        { kind: "topic", text: "1917 год в России" },
      ],
      output: {
        translations: [
          { id: 1, text: "3.2.3Ohm's law" },
          { id: 2, text: "Russia in 1917" },
        ],
      },
    });

    expect(Object.values(words)).toStrictEqual(["3.2.3Ohm's law", "Russia in 1917"]);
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

function problemsOf(language: string, text: string, translation: string) {
  return findExamWordingProblems({ language, lines: [{ kind: "rule", text, translation }] });
}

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

  it("allows a formula's symbols in another alphabet, never a word in it", () => {
    const physics = [
      {
        kind: "topic",
        text: "3.4.3 Закон электромагнитной индукции Фарадея",
        translation: "3.4.3 Faraday's Law of Induction: ℰ = −ΔΦ/Δt",
      },
      {
        kind: "topic",
        text: "3.3.4 Сила Лоренца",
        translation: "3.3.4 Lorentz Force: Fл = |q|vB sin α, from 4πε₀ and the ratio «А/В»",
      },
      { kind: "subject", text: "Φυσική", translation: "Φυσική" },
      { kind: "cutoffCaption", text: "МР ЕГЭ ПК ФИ", translation: "МР EGE ПК ФИ" },
      { kind: "topic", text: "1.1 Сила", translation: "1.1 力" },
    ];

    expect(findExamWordingProblems({ language: "en", lines: physics })).toStrictEqual([
      "Line 3 isn't in the learner's language",
      "Line 4 isn't in the learner's language",
      "Line 5 isn't in the learner's language",
    ]);
  });

  it("allows a number the line spells as a word written as a digit, never a new score", () => {
    const rules = [
      {
        kind: "rule",
        text: "При расхождении баллов двух экспертов назначается третья проверка.",
        translation: "2人の採点者の点数に差がある場合、3人目の採点を行う。",
      },
      {
        kind: "rule",
        text: "Минимальный балл устанавливается Рособрнадзором.",
        translation: "最低点は36点で、ロソブルナドゾルが定める。",
      },
      {
        kind: "rule",
        text: "Минимальный балл: 27 из 100.",
        translation: "最低点は100点中27.5点。",
      },
    ];

    expect(findExamWordingProblems({ language: "ja", lines: rules })).toStrictEqual([
      "Line 2 adds a number",
      "Line 3 adds a number",
    ]);
  });

  it("allows a number written with another thousands separator, never another number", () => {
    const text = "Redação: de 200 a 1600 pontos.";

    expect([
      problemsOf("en", text, "Essay: from 200 to 1,600 points."),
      problemsOf("fr", text, "Rédaction : de 200 à 1\u202F600 points."),
      problemsOf("en", "De 200 a 1.600 pontos.", "From 200 to 1,600 points."),
      problemsOf("en", "De 200 a 1.600 pontos.", "From 200 to 1600 points."),
      problemsOf("de", "Peso 2,5 de 1000.", "Gewicht 2,5 von 1.000."),
      problemsOf("en", "Часть 2: 100 баллов.", "Part 2: 100 points."),
    ]).toStrictEqual([[], [], [], [], [], []]);

    expect([
      problemsOf("en", text, "Essay: from 200 to 1,650 points."),
      problemsOf("en", text, "Essay: from 200 to 16,000 points."),
      problemsOf("en", "Peso 0,125.", "Weight 125."),
    ]).toStrictEqual([
      ["Line 1 loses a number", "Line 1 adds a number"],
      ["Line 1 loses a number", "Line 1 adds a number"],
      ["Line 1 loses a number"],
    ]);
  });

  it("reads each side's numbers the way its language writes them", () => {
    const line = {
      kind: "rule",
      text: "De 0,250 a 1,250 ponto.",
      translation: "From 0.250 to 1250 points.",
    };

    expect(
      findExamWordingProblems({ language: "en", lines: [line], noticeLanguage: "pt-BR" }),
    ).toStrictEqual(["Line 1 loses a number", "Line 1 adds a number"]);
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
