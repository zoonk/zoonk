import readSheets from "read-excel-file/node";
import { describe, expect, it } from "vitest";
import { makeTab } from "./make-tab";
import { type Column, writeWorkbook } from "./write-workbook";

const column = (heading: string, kind: Column["kind"]): Column => ({
  heading,
  kind,
  meaning: `What ${heading} is`,
  width: 12,
});

/** Read back by a library that isn't ours, as somebody's own spreadsheet would. */
async function readBack(book: Parameters<typeof writeWorkbook>[0]) {
  const bytes = await new Response(writeWorkbook(book)).arrayBuffer();
  const sheets = await readSheets(Buffer.from(bytes));
  return Object.fromEntries(sheets.map(({ data, sheet }) => [sheet, data]));
}

type Row = { day: string | null; name: string; right: number | null; share: number | null };

const ROWS: Row[] = [
  { day: "2026-03-04", name: "Ana “Nina” Conceição & <Bo>", right: 3, share: 0.91 },
  { day: null, name: '=HYPERLINK("x")\u0000', right: null, share: null },
];

async function* twoAtATime(): AsyncGenerator<Row[]> {
  yield ROWS;
  yield ROWS.slice(0, 1);
}

/** As a class nobody gave anything to comes, before one that has something. */
async function* withEmptyOnes(): AsyncGenerator<Row[]> {
  yield [];
  yield ROWS.slice(0, 1);
  yield [];
}

const tab = (name: string, rows = twoAtATime()) =>
  makeTab({
    about: "A row for each student",
    columns: [
      { ...column("Student", "text"), value: (row) => row.name },
      { ...column("Day", "day"), value: (row) => row.day },
      { ...column("Right answers", "number"), value: (row) => row.right },
      { ...column("Took part", "percent"), value: (row) => row.share },
    ],
    name,
    rows,
  });

describe(writeWorkbook, () => {
  it("has each thing as what it is: words, numbers, days and nothing at all", async () => {
    const { Students: students } = await readBack({
      facts: [],
      readMe: "Read me",
      tabs: [tab("Students")],
      title: "7B",
    });

    const ana = ["Ana “Nina” Conceição & <Bo>", new Date("2026-03-04"), 3, 0.91];

    expect(students).toStrictEqual([
      ["Student", "Day", "Right answers", "Took part"],
      ana,
      // Words that look like a formula stay words.
      ['=HYPERLINK("x")', null, null, null],
      ana,
    ]);
  });

  it("keeps what comes after a class with nothing in it", async () => {
    const { Students: students } = await readBack({
      facts: [],
      readMe: "Read me",
      tabs: [tab("Students", withEmptyOnes())],
      title: "7B",
    });

    expect(students).toHaveLength(2);
  });

  it("needs no newer zip than a spreadsheet may have, or Excel refuses it", async () => {
    const book = writeWorkbook({
      facts: [],
      readMe: "Read me",
      tabs: [tab("Students")],
      title: "7B",
    });

    const bytes = Buffer.from(await new Response(book).arrayBuffer());
    const entry = Buffer.from("PK\u0001\u0002");
    const needs: number[] = [];

    for (let at = bytes.indexOf(entry); at >= 0; at = bytes.indexOf(entry, at + 1)) {
      needs.push(bytes.readUInt16LE(at + "PK\u0001\u0002".length + 2));
    }

    expect(needs).toStrictEqual(Array.from({ length: 7 }, () => 20));
  });

  it("explains every tab and every column in the first one", async () => {
    const book = await readBack({
      facts: ["Made on March 4"],
      readMe: "Read me",
      tabs: [tab("Students"), tab("Students")],
      title: "7B",
    });

    const [readMe = "", ...others] = Object.keys(book);
    const words = book[readMe]?.flat() ?? [];

    expect(readMe).toBe("Read me");
    expect(others).toHaveLength(2);

    expect(words).toStrictEqual(
      expect.arrayContaining([
        "7B",
        "Made on March 4",
        "A row for each student",
        "What Student is",
        "What Took part is",
      ]),
    );
  });
});
