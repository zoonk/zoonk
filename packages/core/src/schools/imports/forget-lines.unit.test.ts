import { describe, expect, it } from "vitest";
import { forgetLines } from "./forget-lines";
import { type ImportContent } from "./import-content";

const OF_AVA = { ids: ["ava"], names: ["Ava Moss"] };

function toList(rows: string[][], more: Partial<ImportContent> = {}): ImportContent {
  return {
    answers: { classes: {}, rows: {}, samePerson: {} },
    chosen: {},
    filled: [],
    leftOut: [],
    sheets: [{ name: null, rows }],
    ...more,
  };
}

describe("a list a student is forgotten in", () => {
  it.each([
    ["Ava Moss", "Moss,Ava"],
    ["Ava Moss", "MOSS, Ava (new)"],
    ["Róisín O’Neil", "ONeil Roisin"],
    ["Roisin ONeil", "O'Neil, Róisín"],
    ["Ana-Clara Reis", "Reis, Ana Clara"],
  ])("loses the line of %s, written as %s", (name, written) => {
    const { sheets } = forgetLines(toList([[written, "555 0101"]]), { ids: [], names: [name] });

    expect(sheets[0]?.rows).toStrictEqual([["", ""]]);
  });

  it("keeps everybody else's lines where they were", () => {
    const rows = [
      ["Name", "Phone"],
      ["Moss, Ava", "555 0101"],
      ["Mossman, Ava", "555 0102"],
      ["Reis, Mariana", "555 0103"],
    ];

    const { filled, sheets } = forgetLines(
      toList(rows, {
        filled: [
          { homeAddress: "1 River St", id: "ava" },
          { homeAddress: "2 River St", id: "ben" },
        ],
      }),
      { ids: ["ava"], names: ["Ava Moss", "Ana Reis"] },
    );

    expect(sheets[0]?.rows).toStrictEqual([rows[0], ["", ""], rows[2], rows[3]]);
    expect(filled).toStrictEqual([{ homeAddress: "2 River St", id: "ben" }]);
  });

  it("loses the lines they came from, whatever they're called by now", () => {
    const { lines, sheets } = forgetLines(
      toList(
        [
          ["Ava Moss", "555 0101"],
          ["Ben Ito", "555 0102"],
        ],
        { lines: { ava: ["0.1"], ben: ["0.2"] } },
      ),
      { ids: ["ava"], names: ["Ava Reed"] },
    );

    expect(sheets[0]?.rows).toStrictEqual([
      ["", ""],
      ["Ben Ito", "555 0102"],
    ]);

    expect(lines).toStrictEqual({ ben: ["0.2"] });
  });

  it("loses a line whose name somebody put right", () => {
    const { answers, sheets } = forgetLines(
      toList([["Mosss Avva", "555 0101"]], {
        answers: { classes: {}, rows: { "0.1": { name: "Ava Moss" } }, samePerson: {} },
      }),
      OF_AVA,
    );

    expect(sheets[0]?.rows).toStrictEqual([["", ""]]);
    expect(answers.rows).toStrictEqual({});
  });

  it("loses what every class in Duolingo calls them", () => {
    const line = { account: 0, language: "Spanish", line: 2, room: "7A" };

    const { answers, duolingo } = forgetLines(
      toList([], {
        answers: {
          classes: {},
          rows: { "duolingo.1": { name: "Avva" }, "duolingo.2": { name: "Benjamin Ito" } },
          samePerson: {},
        },
        duolingo: [
          { ...line, name: "Ava Moss" },
          { ...line, name: "avocado07", room: "Club" },
          { ...line, account: 2, name: "Ben Ito" },
        ],
      }),
      OF_AVA,
    );

    expect(duolingo?.map(({ name }) => name)).toStrictEqual(["", "", "Ben Ito"]);
    expect(answers.rows).toStrictEqual({ "duolingo.2": { name: "Benjamin Ito" } });
  });
});
