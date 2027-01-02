import { describe, expect, it } from "vitest";
import {
  findNamesInDocument,
  findQuotedEntries,
  isPassageInDocument,
  statesNumber,
} from "./passage-check";

const NOTICE = `4.1 As provas objetivas serão aplicadas em 8 e 15 de novembro de 2026.
4.2 A prova de Linguagens, Códigos e suas Tecnologias terá 45 (quarenta e cinco) ques-
tões de múltipla escolha, com 5 alternativas cada.`;

describe(isPassageInDocument, () => {
  it("finds a passage quoted exactly, whatever its spacing and case", () => {
    expect(
      isPassageInDocument({
        passage: "as provas  objetivas serão aplicadas em 8 e 15 de novembro de 2026",
        text: NOTICE,
      }),
    ).toBe(true);
  });

  it("finds a passage across a hyphenated line break from PDF text", () => {
    expect(
      isPassageInDocument({
        passage: "terá 45 (quarenta e cinco) questões de múltipla escolha",
        text: NOTICE,
      }),
    ).toBe(true);
  });

  it("rejects a passage with a number the document doesn't state", () => {
    expect(
      isPassageInDocument({
        passage: "A prova de Linguagens, Códigos e suas Tecnologias terá 60 questões",
        text: NOTICE,
      }),
    ).toBe(false);
  });

  it("rejects quotes too short to identify anything", () => {
    expect(isPassageInDocument({ passage: "2026", text: NOTICE })).toBe(false);
  });
});

describe(findNamesInDocument, () => {
  it("finds names stated word for word, whatever their case, punctuation and line breaks", () => {
    const found = findNamesInDocument({
      names: ["Linguagens, códigos e suas tecnologias", "questões de múltipla escolha", "provas"],
      text: NOTICE,
    });

    expect([...found]).toStrictEqual([
      "Linguagens, códigos e suas tecnologias",
      "questões de múltipla escolha",
      "provas",
    ]);
  });

  it("skips names the document doesn't state as whole words in that order", () => {
    const found = findNamesInDocument({
      names: ["Matemática", "alternativa", "múltipla escolha de questões", " "],
      text: NOTICE,
    });

    expect(found.size).toBe(0);
  });
});

describe(findQuotedEntries, () => {
  const TABLE = [
    "| Algebra | linear equations | 35% |",
    "| Advanced Algebra | 15% |",
    "Problem-",
    "Solving 50%",
  ].join("\n");

  const names = ["Algebra", "Advanced Algebra", "Problem-Solving"];
  const entries = (passage: string) => findQuotedEntries({ names, passage, text: TABLE });

  it("reads each name's entry from the page where it holds the quote, skipped cells included", () => {
    expect(entries("Algebra … 35%")).toStrictEqual([
      { entry: "algebra | linear equations | 35", name: "Algebra" },
    ]);
  });

  it("allows adjacent words to wrap around skipped cells on the same row", () => {
    const text =
      "Advanced\nAlgebra | linear equations | short response | 15% | 12 items | 45 points";

    expect(
      findQuotedEntries({ names, passage: "Advanced Algebra … 15% … 45 points", text }),
    ).toStrictEqual([{ entry: text.toLowerCase(), name: "Advanced Algebra" }]);
  });

  it("lets an ellipsis stand for the skills listed between a heading and its share", () => {
    const text =
      "Algebra | Linear equations in one variable, systems of two equations in two variables | 35%";

    expect(findQuotedEntries({ names, passage: "Algebra … 35%", text })).toStrictEqual([
      { entry: text.toLowerCase().slice(0, -1), name: "Algebra" },
    ]);
  });

  it("reads a row whose quote leaves out a long cell, as the SAT's guide lists each domain's skills", () => {
    const claim =
      "Measures the ability to apply quantitative reasoning about ratios, rates and units";

    const skills =
      "Ratios, rates, proportional relationships, and units; Percentages; 1-variable data: distributions and measures of center and spread; 2-variable data: models and scatterplots; Probability and conditional probability; Inference from sample statistics and margin of error; Evaluating statistical claims: observational studies and experiments";

    const text = `| Problem-Solving and Data Analysis | ${claim} | ${skills} | 5–7 questions |`;

    const read = (passage: string) =>
      findQuotedEntries({ names: ["Problem-Solving and Data Analysis"], passage, text });

    const row = [
      {
        entry: expect.stringMatching(/experiments \| 5-7 questions$/u),
        name: "Problem-Solving and Data Analysis",
      },
    ];

    expect(read(`Problem-Solving and Data Analysis | ${claim} | 5–7 questions`)).toStrictEqual(row);
    expect(read("Problem-Solving and Data Analysis … 5–7 questions")).toStrictEqual(row);
  });

  it("doesn't join rows a nested table puts on one line", () => {
    const skills =
      "equations, systems, inequalities, functions, graphs, models, rates, ratios, units";

    const text = `| Algebra | ${skills} | 20% |  | Algebra | ${skills} | 80% |`;

    expect(findQuotedEntries({ names, passage: "Algebra | 80%", text })).toStrictEqual([
      { entry: `algebra | ${skills} | 80`, name: "Algebra" },
    ]);

    const countFirst = `| 10 | Algebra | ${skills} |  | 30 | Geometry | circles |`;

    expect(findQuotedEntries({ names, passage: "Algebra | 30", text: countFirst })).toStrictEqual(
      [],
    );
  });

  it("reads only the quoted occurrence of a heading on a long line", () => {
    const text = `${"Algebra 20% | ".repeat(150)}${"1,".repeat(30)} Algebra 80%`;

    expect(findQuotedEntries({ names, passage: "Algebra 80%", text })).toHaveLength(1);
  });

  it("doesn't bridge a long unbroken cell", () => {
    const text = `Algebra | ${"x".repeat(2000)} | 35%`;

    expect(findQuotedEntries({ names, passage: "Algebra … 35%", text })).toStrictEqual([]);
  });

  it("cuts at the next name, even a longer one holding this one", () => {
    expect(
      findQuotedEntries({
        names,
        passage: "Algebra 15%",
        text: "Algebra 35%, Advanced Algebra 15%",
      }),
    ).toStrictEqual([
      { entry: "algebra 35%, ", name: "Algebra" },
      { entry: "advanced algebra 15", name: "Advanced Algebra" },
    ]);
  });

  it("skips words only within a line, so a quote can't join two rows", () => {
    expect(entries("Algebra 15%")).toStrictEqual([]);
  });

  it("reads the whole number the page writes where the quote stops inside it", () => {
    expect(
      findQuotedEntries({ names, passage: "Algebra | 1", text: "| Algebra | 1.000 questions |" }),
    ).toStrictEqual([{ entry: "algebra | 1.000", name: "Algebra" }]);

    expect(
      findQuotedEntries({ names, passage: "Algebra | 28", text: "| Algebra | 28,00 |" }),
    ).toStrictEqual([{ entry: "algebra | 28,00", name: "Algebra" }]);
  });

  it("finds nothing when a word is missing or out of order", () => {
    expect(entries("Algebra … 20%")).toStrictEqual([]);
    expect(entries("50% … Problem-Solving")).toStrictEqual([]);
  });
});

describe(statesNumber, () => {
  it("reads a number written with a decimal comma or cents", () => {
    expect(statesNumber({ passage: "nota de 0 a 28,00 pontos", value: 28 })).toBe(true);
    expect(statesNumber({ passage: "valendo 2,5 pontos", value: 2.5 })).toBe(true);
  });

  it("never reads a number inside a longer one", () => {
    expect(statesNumber({ passage: "1.000 pontos", value: 1 })).toBe(false);
    expect(statesNumber({ passage: "141313", value: 14 })).toBe(false);
    expect(statesNumber({ passage: "28,5 pontos", value: 28 })).toBe(false);
  });
});
