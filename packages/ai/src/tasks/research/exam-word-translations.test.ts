import { describe, expect, it } from "vitest";
import { readExamWordTranslations } from "./exam-word-translations";

const lines = [
  { kind: "subject", text: "Алгебра" },
  { kind: "subject", text: "Геометрия" },
  { kind: "rule", text: "Минимальный балл: 27 из 100." },
];

function read(translations: { id: number; text: string }[]) {
  return readExamWordTranslations({ lines, output: { translations } });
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

    expect(problems).toStrictEqual(['Line 3 loses a number of "Минимальный балл: 27 из 100."']);
  });

  it("refuses two names of one kind that read the same", () => {
    const { problems } = read([
      { id: 1, text: "Mathematics" },
      { id: 2, text: "mathematics" },
      { id: 3, text: "Minimum score: 27 out of 100." },
    ]);

    expect(problems).toStrictEqual(['"Алгебра" and "Геометрия" are both "Mathematics"']);
  });
});
