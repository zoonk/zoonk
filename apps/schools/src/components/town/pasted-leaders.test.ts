import { describe, expect, it } from "vitest";
import { readPastedLeaders } from "./pasted-leaders";

const schools = [
  { id: "a", name: "Escola Boa Vista" },
  { id: "b", name: "Escola Monte Alto" },
  { id: "c", name: "Escola Rio Manso" },
];

const read = (text: string, from = "a") => readPastedLeaders({ from, schools, text });

describe("principals pasted from a spreadsheet", () => {
  it("go to the school each line names, in whatever order, and a school that isn't here is left out", () => {
    const pasted = read(
      "Escola\tDiretora\tEmail\nESCOLA RIO MANSO\tZilda Reis\tzilda@example.com\nEscola Outra\tIvo Paz\tivo@example.com\nescola boa vista\tCélia Prado\t",
    );

    expect(pasted).toStrictEqual(
      new Map([
        ["c", { email: "zilda@example.com", name: "Zilda Reis" }],
        ["a", { email: "", name: "Célia Prado" }],
      ]),
    );
  });

  it("go down from where they were pasted when no line names a school", () => {
    expect(
      read("Ivo Santana\tivo@example.com\r\nZilda Reis\tzilda@example.com\r\n", "b"),
    ).toStrictEqual(
      new Map([
        ["b", { email: "ivo@example.com", name: "Ivo Santana" }],
        ["c", { email: "zilda@example.com", name: "Zilda Reis" }],
      ]),
    );
  });

  it("leaves an ordinary name or address as it's typed", () => {
    expect(read("Ivo Santana")).toBeNull();
    expect(read("ivo@example.com")).toBeNull();
  });
});
