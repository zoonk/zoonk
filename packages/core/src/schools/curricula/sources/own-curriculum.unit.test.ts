import { describe, expect, it } from "vitest";
import { findPlace } from "../../places/find-place";
import { readCurriculumSheet } from "./spreadsheet";

const { stages, subjects } = findPlace({ code: "BR" });

describe("a school's own curriculum", () => {
  it("reads grades the way people write them, and gives back what it can't read", () => {
    const { items, problems } = readCurriculumSheet({
      columns: { code: 0, grade: 2, parent: 3, subject: 4, text: 1 },
      rows: [
        ["R1", "Montar um circuito simples", "6º ano", "Robótica", "computação"],
        ["", "Programar um sensor", "6º ao 9º ano", "Robótica", "Computação"],
        ["", "Cuidar da horta", "1, 2 e 3", "", "Ciências"],
        ["", "Debater uma notícia", "1ª série", "", ""],
        ["", "", "", "", ""],
        ["R2", "", "6", "", ""],
        ["", "Ler um gráfico", "2ª série do EM", "", ""],
      ],
      stages,
      subjects,
    });

    expect(
      items.map(({ code, grades, subjects: own, text }) => [text, code, grades, own]),
    ).toStrictEqual([
      ["Robótica", null, ["6", "7", "8", "9"], ["computing"]],
      ["Montar um circuito simples", "R1", ["6"], ["computing"]],
      ["Programar um sensor", null, ["6", "7", "8", "9"], ["computing"]],
      ["Cuidar da horta", null, ["1", "2", "3"], ["science"]],
      ["Debater uma notícia", null, ["EM1"], []],
    ]);

    expect(problems).toStrictEqual([
      { problem: "no-text", row: 6, value: "" },
      { problem: "unknown-grade", row: 7, value: "2ª série do EM" },
    ]);
  });
});
