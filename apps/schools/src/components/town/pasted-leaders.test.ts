import { describe, expect, it } from "vitest";
import { readPastedLeaders } from "./pasted-leaders";

const schools = [
  { id: "boa", name: "Escola Boa Vista" },
  { id: "monte", name: "Escola Monte Alto" },
  { id: "rio", name: "Escola Rio Manso" },
];

const ana = { email: "ana@example.org", name: "Ana Prado" };
const cara = { email: "cara@example.org", name: "Cara Nunes" };

const read = (text: string, { from = "boa", list = schools } = {}) => {
  const pasted = readPastedLeaders({ from, schools: list, text });
  return pasted && { leaders: Object.fromEntries(pasted.leaders), unplaced: pasted.unplaced };
};

describe("principals pasted from a spreadsheet", () => {
  it("go to the school each line names, in whatever order, and one that isn't here is said", () => {
    expect(
      read(
        "Escola\tDiretora\tEmail\nESCOLA RIO MANSO\tCara Nunes\tcara@example.org\nEscola Outra\tIvo Paz\tivo@example.org\nescola boa vista\tAna Prado\tana@example.org",
      ),
    ).toStrictEqual({ leaders: { boa: ana, rio: cara }, unplaced: ["Escola Outra, Ivo Paz"] });
  });

  it("go down from where they were pasted when they're only people, an empty row being a school's", () => {
    expect(
      read("Ana Prado\tana@example.org\r\n\t\r\nCara Nunes\tcara@example.org\r\n"),
    ).toStrictEqual({ leaders: { boa: ana, rio: cara }, unplaced: [] });

    // The first school has nobody, or somebody with no address.
    expect(read("\t\nCara Nunes\tcara@example.org")?.leaders).toStrictEqual({ monte: cara });

    expect(read("Ivo Paz\t\nCara Nunes\tcara@example.org")?.leaders).toStrictEqual({
      boa: { email: "", name: "Ivo Paz" },
      monte: cara,
    });

    expect(
      read("Name\tEmail\nAna Prado\tana@example.org\nCara Nunes\tcara@example.org", {
        from: "rio",
      }),
    ).toStrictEqual({ leaders: { rio: ana }, unplaced: ["Cara Nunes"] });
  });

  it("go to nobody's school by their place when they name schools that aren't here", () => {
    expect(
      read("Escola D\tAna Prado\tana@example.org\nEscola E\tCara Nunes\tcara@example.org"),
    ).toStrictEqual({ leaders: {}, unplaced: ["Escola D, Ana Prado", "Escola E, Cara Nunes"] });
  });

  it("are never guessed between two schools of one name, nor two people for one school", () => {
    const list = [...schools, { id: "other", name: "Escola Boa Vista" }];

    expect(
      read(
        "Escola Boa Vista\tAna Prado\tana@example.org\nEscola Rio Manso\tCara Nunes\tcara@example.org\nEscola Rio Manso\tIvo Paz\t",
        { list },
      ),
    ).toStrictEqual({
      leaders: { rio: cara },
      unplaced: ["Escola Boa Vista, Ana Prado", "Escola Rio Manso, Ivo Paz"],
    });
  });

  it("leaves an ordinary name or address as it's typed", () => {
    expect(read("Ivo Santana")).toBeNull();
    expect(read("ivo@example.com")).toBeNull();
  });
});
