import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readFileRows, readPastedRows } from "../../joining/list/read-rows";
import { readPast } from "./read-past";

const TODAY = "2026-12-24";

type Read = {
  country?: string;
  name?: string | null;
  sheets?: { name: string; rows: string[][] }[];
};

/** Who took what, as "Nina Park | First aid | day | until", so a sheet and what was read of it stand side by side. */
function read(rows: readonly (readonly string[])[], { country = "US", sheets }: Read = {}) {
  const list = readPast(sheets ?? [{ name: null, rows }], { country, today: TODAY });

  return {
    taken: (list?.lines ?? [])
      .filter(({ doneOn, isTaken }) => doneOn !== null || isTaken)
      .map(({ doneOn, name, training, validUntil }) =>
        [name, training ?? "?", doneOn ?? "no day", validUntil].filter(Boolean).join(" | "),
      ),
    unclear: (list?.lines ?? [])
      .filter(({ doneOn, isTaken }) => doneOn === null && !isTaken)
      .map(({ name, training, unclear }) => [name, training, unclear].filter(Boolean).join(" | ")),
    unread: list?.unread ?? [],
  };
}

const EACH = [
  "Nina Park | First aid | 2025-03-14",
  "Nina Park | Forklifts | 2025-02-10",
  "Leo Martins | First aid | 2025-03-15",
];

describe("a sheet with a column for each training", () => {
  it("reads one as an office keeps it: a title on top, notes at the end and a slip in half of its cells", () => {
    expect(
      read([
        ["Lakeside PT – staff training log 2025 (Priya)", "", "", "", "", ""],
        ["", "", "", "", "", ""],
        ["Name", "Job", "HIPAA", "CPR/BLS", "harassment (1hr)", "notes"],
        ["Weiss, Alan DPT", "owner", "3/4/25", "exp 6/26", "yes - 2 hr Mar", "his other clinic"],
        ["Priya Raman", "office mgr", "3/4/2025", "-", "3/11/25", ""],
        ["Tomás Ortega", "PT", "March 4", "2025-02-10", "3/11/25", ""],
        ["ortega tomas", "", "", "", "", "duplicate??"],
        ["Dana Whitfield", "PT", "3/4/25", "2/10/25", "NO", ""],
        ["Mei-Ling Chow", "PT asst", "3/5/25 (late)", "2/10/25", "ask Sam", "leave from Nov"],
        ["Jorge P.", "front desk", "", "", "3/11/25", "started April"],
        ["Liz Tran", "billing", "3/4/25", "n/a", "3/11/27", ""],
      ]),
    ).toStrictEqual({
      taken: [
        "Alan DPT Weiss | HIPAA | 2025-03-04",
        "Alan DPT Weiss | CPR/BLS | no day | 2026-06-30",
        "Alan DPT Weiss | harassment (1hr) | no day",
        "Priya Raman | HIPAA | 2025-03-04",
        "Priya Raman | harassment (1hr) | 2025-03-11",
        "Tomás Ortega | HIPAA | no day",
        "Tomás Ortega | CPR/BLS | 2025-02-10",
        "Tomás Ortega | harassment (1hr) | 2025-03-11",
        "Dana Whitfield | HIPAA | 2025-03-04",
        "Dana Whitfield | CPR/BLS | 2025-02-10",
        "Mei-Ling Chow | HIPAA | 2025-03-05",
        "Mei-Ling Chow | CPR/BLS | 2025-02-10",
        "Jorge P. | harassment (1hr) | 2025-03-11",
        "Liz Tran | HIPAA | 2025-03-04",
      ],
      unclear: [
        "Mei-Ling Chow | harassment (1hr) | ask Sam",
        "Liz Tran | harassment (1hr) | 3/11/27",
      ],
      unread: ["Job", "notes"],
    });
  });

  it.each([
    [
      "its names first and nothing else",
      "US",
      [
        ["Name", "Email", "First aid", "Forklifts"],
        ["Nina Park", "nina@finch.example", "3/14/25", "2/10/25"],
        ["Leo Martins", "leo@finch.example", "3/15/25", ""],
      ],
    ],
    [
      "the day before the month",
      "BR",
      [
        ["Colaborador", "First aid", "Forklifts"],
        ["Nina Park", "14/03/2025", "10/02/2025"],
        ["Leo Martins", "15/03/2025", ""],
      ],
    ],
    [
      "days with months in words, in four languages",
      "BR",
      [
        ["Nome", "First aid", "Forklifts"],
        ["Nina Park", "14 de março de 2025", "10-Feb-25"],
        ["Leo Martins", "15. März 2025", ""],
      ],
    ],
    [
      "days as Japan and Korea write them",
      "JP",
      [
        ["氏名", "First aid", "Forklifts"],
        ["Nina Park", "2025年3月14日", "2025. 2. 10."],
        ["Leo Martins", "2025/3/15", "未受講"],
      ],
    ],
    [
      "names in two columns",
      "US",
      [
        ["Last", "First", "First aid", "Forklifts"],
        ["Park", "Nina", "3/14/25", "2/10/25"],
        ["Martins", "Leo", "3/15/25", ""],
      ],
    ],
    [
      "a first name under the word for a whole one",
      "BR",
      [
        ["Nome", "Sobrenome", "First aid", "Forklifts"],
        ["Nina", "Park", "14/03/2025", "10/02/2025"],
        ["Leo", "Martins", "15/03/2025", ""],
      ],
    ],
    [
      "nothing over its names",
      "US",
      [
        ["", "First aid", "Forklifts"],
        ["Nina Park", "3/14/25", "2/10/25"],
        ["Leo Martins", "3/15/25", ""],
      ],
    ],
    [
      "a word over its names that we don't know, a title, and empty rows",
      "US",
      [
        ["Finch Home"],
        [],
        ["Crew", "First aid", "Forklifts"],
        [],
        ["Nina Park", "3/14/25", "2/10/25"],
        ["Leo Martins", "3/15/25", "no"],
        [],
        ["Total", "2", "1"],
      ],
    ],
    [
      "a kind of training over a group of them",
      "US",
      [
        ["", "Every year", "", "Once"],
        ["Employee", "First aid", "Forklifts", "Ladders"],
        ["Nina Park", "3/14/25", "2/10/25", ""],
        ["Leo Martins", "3/15/25", "", "no"],
      ],
    ],
    [
      "names over two rows, and the trainings in the second",
      "US",
      [
        ["Employee", "Mandatory", ""],
        ["", "First aid", "Forklifts"],
        ["Nina Park", "3/14/25", "2/10/25"],
        ["Leo Martins", "3/15/25", ""],
      ],
    ],
    [
      "its names again on each page",
      "US",
      [
        ["Name", "First aid", "Forklifts"],
        ["Nina Park", "3/14/25", "2/10/25"],
        ["Name", "First aid", "Forklifts"],
        ["Leo Martins", "3/15/25", ""],
      ],
    ],
    [
      "birthdays and first days, which are no training",
      "US",
      [
        ["Name", "Date of birth", "Hire date", "First aid", "Forklifts"],
        ["Nina Park", "5/1/1990", "1/6/2020", "3/14/25", "2/10/25"],
        ["Leo Martins", "7/9/1985", "1/6/2021", "3/15/25", ""],
      ],
    ],
  ])("reads one with %s", (_what, country, rows) => {
    expect(read(rows, { country }).taken).toStrictEqual(EACH);
  });

  it.each([
    [
      "under each training",
      [
        ["Name", "First aid", "", "Forklifts", ""],
        ["", "Date", "Expires", "Date", "Expires"],
        ["Nina Park", "3/14/25", "3/14/27", "2/10/25", "2/10/28"],
      ],
    ],
    [
      "after each training",
      [
        ["Name", "First aid", "Expires", "Forklifts", "Expires"],
        ["Nina Park", "3/14/25", "3/14/27", "2/10/25", "2/10/28"],
      ],
    ],
    [
      "in the name of each column",
      [
        ["Name", "First aid (date)", "First aid (expires)", "Forklifts date", "Forklifts expiry"],
        ["Nina Park", "3/14/25", "3/14/27", "2/10/25", "2/10/28"],
      ],
    ],
  ])("reads the day it's good until, %s", (_where, rows) => {
    expect(read(rows).taken).toStrictEqual([
      "Nina Park | First aid | 2025-03-14 | 2027-03-14",
      "Nina Park | Forklifts | 2025-02-10 | 2028-02-10",
    ]);
  });

  it("takes a tick for a yes with no day, and a cross or a dash for a no", () => {
    expect(
      read([
        ["Name", "First aid", "Forklifts", "Hours"],
        ["Nina Park", "x", "OK", "2"],
        ["Leo Martins", "✓", "✗", "1.5"],
        ["Ada Cole", "-", "Sim", "3"],
        ["Bo Lee", "pending", "N/A", "2"],
      ]),
    ).toStrictEqual({
      taken: [
        "Nina Park | First aid | no day",
        "Nina Park | Forklifts | no day",
        "Leo Martins | First aid | no day",
        "Ada Cole | Forklifts | no day",
      ],
      unclear: [],
      unread: ["Hours"],
    });
  });

  it("gives a tick the day beside it, or the one over it", () => {
    expect(
      read([
        ["Name", "First aid", "Date", "Forklifts", "Date"],
        ["Nina Park", "x", "3/14/25", "x", "2/10/25"],
        ["Leo Martins", "x", "3/15/25", "", ""],
      ]).taken,
    ).toStrictEqual(EACH);

    expect(
      read([
        ["Name", "Date", "First aid", "Forklifts"],
        ["Nina Park", "3/14/25", "x", "x"],
      ]).taken,
    ).toStrictEqual(["Nina Park | First aid | 2025-03-14", "Nina Park | Forklifts | 2025-03-14"]);

    expect(
      read([
        ["Name", "First aid 3/14/25", "Forklifts 2/10/25"],
        ["Nina Park", "x", "x"],
      ]).taken,
    ).toStrictEqual([
      "Nina Park | First aid 3/14/25 | 2025-03-14",
      "Nina Park | Forklifts 2/10/25 | 2025-02-10",
    ]);
  });

  it("reads one turned on its side, with people across the top", () => {
    expect(
      read([
        ["Training", "Nina Park", "Leo Martins"],
        ["First aid", "3/14/25", "3/15/25"],
        ["Forklifts", "2/10/25", ""],
      ]).taken,
    ).toStrictEqual(EACH);
  });
});

describe("a list with a line for each training", () => {
  it("reads the rows under a name written once as that person's", () => {
    expect(
      read([
        ["Name", "Course", "Date"],
        ["Nina Park", "First aid", "3/14/25"],
        ["", "Forklifts", "2/10/25"],
        ["Leo Martins", "First aid", "3/15/25"],
      ]).taken,
    ).toStrictEqual(EACH);
  });

  it("keeps a course whose name has the word for a day in it", () => {
    expect(
      read(
        [
          ["Nome", "Data protection", "Data security"],
          ["Nina Park", "14/03/2025", "10/02/2025"],
        ],
        { country: "BR" },
      ).taken,
    ).toStrictEqual([
      "Nina Park | Data protection | 2025-03-14",
      "Nina Park | Data security | 2025-02-10",
    ]);
  });

  it("says which lines have no day it can use", () => {
    expect(
      read([
        ["Name", "Course", "Completed"],
        ["Nina Park", "First aid", ""],
        ["Leo Martins", "First aid", "3/14/62"],
        ["Ada Cole", "First aid", "3/14/25"],
      ]),
    ).toStrictEqual({
      taken: ["Ada Cole | First aid | 2025-03-14"],
      unclear: ["Nina Park | First aid", "Leo Martins | First aid | 3/14/62"],
      unread: [],
    });
  });

  // As the empty field shows it in each language (`apps/teams/messages`).
  it.each([
    ["DE", "Nina Becker, Erste Hilfe, 20.03.2026\nLeon Hoffmann, Gabelstapler, 04.11.2025"],
    ["US", "Nina Park, First aid, 2026-03-20\nLeo Martins, Forklifts, 2025-11-04"],
    ["MX", "Ana Torres, Primeros auxilios, 20/03/2026\nLuis Ramírez, Montacargas, 04/11/2025"],
    ["FR", "Nina Morel, Premiers secours, 20/03/2026\nLéo Martin, Chariots élévateurs, 04/11/2025"],
    [
      "IT",
      "Giulia Rossi, Primo soccorso, 20/03/2026\nMarco Bianchi, Carrelli elevatori, 04/11/2025",
    ],
    ["JP", "佐藤 美咲, 応急手当, 2026/03/20\n田中 健太, フォークリフト, 2025/11/04"],
    ["KR", "박지은, 응급처치, 2026-03-20\n이민준, 지게차 운전, 2025-11-04"],
    ["PL", "Anna Nowak, Pierwsza pomoc, 20.03.2026\nPiotr Kowalski, Wózki widłowe, 04.11.2025"],
    ["BR", "Ana Souza, Primeiros socorros, 20/03/2026\nLeo Martins, Empilhadeiras, 04/11/2025"],
    ["TR", "Elif Yılmaz, İlk yardım, 20.03.2026\nMert Demir, Forklift, 04.11.2025"],
  ])("reads the box's own example, in %s", async (country, example) => {
    const [one, two] = example.split("\n").map((line) => line.split(", ").slice(0, 2).join(" | "));

    expect(read(await readPastedRows(example), { country })).toStrictEqual({
      taken: [`${one} | 2026-03-20`, `${two} | 2025-11-04`],
      unclear: [],
      unread: [],
    });
  });
});

const SHEET_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
/** 3/14/2025 as a spreadsheet keeps it. */
const MARCH_14 = 45_730;

type Tab = { isHidden?: boolean; merged?: string; name: string; rows: (number | string)[][] };

function toCell(value: number | string, place: string): string {
  if (value === "") {
    return "";
  }

  return typeof value === "number"
    ? `<c r="${place}" s="1"><v>${value}</v></c>`
    : `<c r="${place}" t="inlineStr"><is><t>${value}</t></is></c>`;
}

function makeWorkbook(tabs: readonly Tab[]): Uint8Array {
  const sheets = tabs.map(({ merged, rows }) => {
    const lines = rows.map((row, index) => {
      const cells = row.map((cell, at) => toCell(cell, `${"ABCDEF"[at]}${index + 1}`));
      return `<row r="${index + 1}">${cells.join("")}</row>`;
    });

    const merges = merged ? `<mergeCells><mergeCell ref="${merged}"/></mergeCells>` : "";
    return `<worksheet xmlns="${MAIN}"><sheetData>${lines.join("")}</sheetData>${merges}</worksheet>`;
  });

  const names = tabs.map(
    ({ isHidden, name }, index) =>
      `<sheet name="${name}" sheetId="${index + 1}" r:id="rId${index + 1}"${isHidden ? ' state="hidden"' : ""}/>`,
  );

  const links = tabs.map(
    (_, index) =>
      `<Relationship Id="rId${index + 1}" Type="${RELATIONS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
  );

  const files = {
    "[Content_Types].xml": `<Types xmlns="${PACKAGE}/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELATIONS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${PACKAGE}/relationships">${links.join("")}<Relationship Id="styles" Type="${RELATIONS}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="d/m/yy"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    "xl/workbook.xml": `<workbook xmlns="${MAIN}" xmlns:r="${RELATIONS}"><sheets>${names.join("")}</sheets></workbook>`,
    ...Object.fromEntries(
      sheets.map((sheet, index) => [`xl/worksheets/sheet${index + 1}.xml`, sheet]),
    ),
  };

  return zipSync(
    Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)])),
  );
}

describe("a workbook", () => {
  it("reads every sheet somebody sees, a merged title as a title, and a day as its cell holds it", async () => {
    const bytes = makeWorkbook([
      {
        merged: "A1:C1",
        name: "Shop",
        rows: [
          ["Training 2025", "", ""],
          ["Name", "First aid", "Forklifts"],
          ["Nina Park", MARCH_14, MARCH_14 - 32],
        ],
      },
      {
        name: "Ladders",
        rows: [
          ["Name", "Date"],
          ["Leo Martins", MARCH_14],
        ],
      },
      {
        name: "Phones",
        rows: [
          ["Name", "Phone"],
          ["Ada Cole", "555 0100"],
        ],
      },
      {
        isHidden: true,
        name: "Old",
        rows: [
          ["Name", "First aid"],
          ["Bo Lee", MARCH_14],
        ],
      },
    ]);

    const sheets = await readFileRows({ bytes, contentType: SHEET_TYPE });

    expect(
      readPast(sheets, { country: "US", today: TODAY })?.lines.map(({ doneOn, name, training }) => [
        name,
        training,
        doneOn,
      ]),
    ).toStrictEqual([
      ["Nina Park", "First aid", "2025-03-14"],
      ["Nina Park", "Forklifts", "2025-02-10"],
      ["Leo Martins", "Ladders", "2025-03-14"],
    ]);
  });
});
