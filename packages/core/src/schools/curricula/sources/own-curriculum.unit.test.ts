import { describe, expect, it } from "vitest";
import { findPlace } from "../../places/find-place";
import { casePackageSchema, readCase } from "./case";
import { readCurriculumSheet } from "./spreadsheet";

const { stages, subjects } = findPlace({ code: "BR" });

function uri(identifier: string) {
  return { identifier };
}

function child(item: string, parent: string, sequenceNumber: number) {
  return {
    associationType: "isChildOf",
    destinationNodeURI: uri(parent),
    originNodeURI: uri(item),
    sequenceNumber,
  };
}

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

  it("reads a CASE file as a tree, with grades from the headings", () => {
    const { items } = readCase({
      file: casePackageSchema.parse({
        CFAssociations: [
          child("b", "a", 2),
          child("c", "a", 1),
          child("a", "doc", 1),
          child("d", "b", 1),
        ],
        CFDocument: {
          creator: "Harbor Schools",
          identifier: "doc",
          lastChangeDateTime: "2026-10-01T00:00:00Z",
          title: "Harbor science",
        },
        CFItems: [
          {
            CFItemType: "Topic",
            educationLevel: ["KG", "05"],
            fullStatement: "Water",
            identifier: "a",
          },
          {
            CFItemType: "Standard",
            fullStatement: "Tides",
            humanCodingScheme: "W.2",
            identifier: "b",
          },
          {
            CFItemType: "Standard",
            fullStatement: "Rain",
            humanCodingScheme: "W.1",
            identifier: "c",
          },
          { CFItemType: "Part", fullStatement: "High tide", identifier: "d" },
        ],
      }),
      place: "US",
      subjects: ["science"],
      textUse: "this-school",
    });

    expect(
      items.map(({ grades, parent, teachable, text }) => [text, parent, grades, teachable]),
    ).toStrictEqual([
      ["Water", null, ["K", "5"], false],
      ["Rain", "a", ["K", "5"], true],
      ["Tides", "a", ["K", "5"], true],
      ["High tide", "b", ["K", "5"], true],
    ]);
  });
});
