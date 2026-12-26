import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { ListTooLongError } from "../../../library/data-tables/whole-tables";
import { DOCX_CONTENT_TYPE, PDF_CONTENT_TYPE } from "../../../library/sources/source-limits";
import { makeDocument } from "../../_test-utils/make-document";
import { WORKBOOK_TYPE, makeWorkbook } from "../../_test-utils/make-workbook";
import { type KnownPerson } from "./find-change";
import { planList } from "./plan-list";
import { readDropped, readPeopleSheets } from "./read-people-sheets";
import { type ReadSheets, readFileRows, readPastedRows } from "./read-rows";
import { isTime, isUnnamedSheet } from "./sheet-name";

/** A Saturday. */
const TODAY = new Date("2026-12-26");

async function readList(text: string, country = "US", teams: readonly string[] = []) {
  return readPeopleSheets([{ name: null, rows: await readPastedRows(text) }], {
    country,
    teams,
    today: TODAY,
  });
}

const TYPES: Readonly<Record<string, string>> = {
  ".docx": DOCX_CONTENT_TYPE,
  ".pdf": PDF_CONTENT_TYPE,
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

async function openFixture(name: string) {
  const file = await readFile(join(import.meta.dirname, "_test-fixtures", name));
  return { bytes: new Uint8Array(file), contentType: TYPES[extname(name)] ?? "" };
}

function foundFile(file: ReadSheets | null): ReadSheets {
  if (!file) {
    throw new Error("It should have opened.");
  }

  return file;
}

async function openTabs(tabs: Parameters<typeof makeWorkbook>[0]): Promise<ReadSheets> {
  return foundFile(await readFileRows({ bytes: makeWorkbook(tabs), contentType: WORKBOOK_TYPE }));
}

function tab(name: string, people: readonly string[]) {
  return { name, rows: [["Nome"], ...people.map((person) => [person])] };
}

const ledBy = (lead: string, people: string[]) => [
  ["Nome", "Gestor"],
  ...people.map((person) => [person, lead]),
];

const withEmail = (name: string, email: string) => ({
  name,
  rows: [
    ["Nome", "Email"],
    ["Bruna Reis", email],
    ["Caio Melo", "caio@a.example"],
  ],
});

async function teamsOf(tabs: Parameters<typeof makeWorkbook>[0]) {
  const { listed } = readDropped(await openTabs(tabs), { country: "BR", known: [], today: TODAY });
  return listed.map(({ name, teams: [team = null] }) => [name, team]);
}

function wordLine(text: string): string {
  return `<w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
}

function wordRow(cells: readonly string[]): string {
  return `<w:tr>${cells.map((cell) => `<w:tc>${wordLine(cell)}</w:tc>`).join("")}</w:tr>`;
}

const FINCH = `
Finch Home — people, December;;;;;
Employee;;Work;;;
Last name;First name;E-mail;Department;Manager;Start date
PARK;NINA;Nina.Park@finch.example;Support;Leo Martins;03/02/2026
Cho;Daniel;;Drivers;Elena Petrova;12/28/2026
Cho;Dan;;Warehouse;Elena Petrova;
Lee;Marcus;marcus@finch.example;Support;Leo Martins;
Lee;Marcus;marcus@finch.example;Shops;Leo Martins;
Total;4;;;;
`;

/** Two lines of one name, on one tab with a column of teams, and on a tab for each team. */
async function planBothWays(columns: string, [first, second]: [string, string]) {
  const oneTab = await readList(
    `Name,Team,${columns}\nSam Lee,North,${first}\nSam Lee,South,${second}`,
  );

  const twoTabs = readDropped(
    await openTabs(
      [first, second].map((said, at) => ({
        name: at === 0 ? "North" : "South",
        rows: [
          ["Name", ...columns.split(",")],
          ["Sam Lee", ...said.split(",")],
          [`Ana ${at === 0 ? "Dias" : "Reis"}`],
        ],
      })),
    ),
    { country: "US", known: [], today: TODAY },
  );

  return [oneTab, twoTabs.listed].map((listed) => {
    const { added, doubts } = planList({ known: [], listed });
    const sams = added.filter(({ name }) => name === "Sam Lee");

    return { asks: doubts.map(({ isLikely }) => isLikely), teams: sams.map(({ teams }) => teams) };
  });
}

describe("reading a list of people", () => {
  it("keeps one line about one person whole, and cuts one with many names", async () => {
    await expect(readPastedRows("Nina Park, Forklifts, 2025-11-04")).resolves.toStrictEqual([
      ["Nina Park", "Forklifts", "2025-11-04"],
    ]);

    await expect(readPastedRows("Nina Park, Leo Martins, Marcus Lee")).resolves.toHaveLength(3);
  });

  it.each(["utf-16le", "utf-16be"])(
    "reads a file as Excel's Unicode Text writes it, in %s",
    async (encoding) => {
      const people = [
        ["Name", "Team"],
        ["Łukasz Żółć", "Depo"],
        ["Ayşe Yıldız", "Mağaza, İzmir"],
        ["田中 陽子", "倉庫"],
      ];

      const lines = people.map(
        ([name, team]) => `${name}\t${team?.includes(",") ? `"${team}"` : team}\r\n`,
      );

      const file = Buffer.from(`\uFEFF${lines.join("")}`, "utf16le");
      const bytes = new Uint8Array(encoding === "utf-16be" ? file.swap16() : file);

      await expect(readFileRows({ bytes, contentType: "text/plain" })).resolves.toStrictEqual({
        isWhole: true,
        sheets: [{ name: null, rows: people }],
      });
    },
  );

  it.each(["people.xlsx", "people.docx", "people.pdf", "lines.docx", "lines.pdf"])(
    "reads the people in %s, as Office saves it",
    async (name) => {
      const file = await readFileRows(await openFixture(name));

      const people = readPeopleSheets(file?.sheets ?? [], {
        country: "GB",
        teams: [],
        today: TODAY,
      });

      expect(people.map(({ email, name: person }) => [person, email])).toStrictEqual(
        name.startsWith("lines")
          ? [
              ["Anna Bell", "anna@x.test"],
              ["Carl Dean", "carl@x.test"],
              ["Eva Fox", "eva@x.test"],
            ]
          : [
              ["Margaret Hughes", "margaret.hughes@oakfield.example"],
              ["Joanne Walker", "joanne.walker@oakfield.example"],
              ["David Okafor", "david.okafor@oakfield.example"],
            ],
      );
    },
  );

  it("says it couldn't open a broken file, never that nobody is in it", async () => {
    const { bytes, contentType } = await openFixture("people.xlsx");
    const half = bytes.slice(0, bytes.length / 2);

    await expect(readFileRows({ bytes: half, contentType })).resolves.toBeNull();
  });

  it("finds the columns under two rows of headers and copies each line", async () => {
    const people = await readList(FINCH);

    expect(people).toHaveLength(5);

    expect(people[0]).toStrictEqual({
      email: "nina.park@finch.example",
      firstDay: "2026-03-02",
      language: null,
      lead: "Leo Martins",
      leads: [{ lead: "Leo Martins", team: "Support" }],
      mistyped: null,
      name: "Nina Park",
      notDay: null,
      number: null,
      phone: null,
      place: null,
      row: 0,
      sheet: null,
      teams: ["Support"],
      unread: null,
    });

    expect(people[1]).toMatchObject({ email: null, firstDay: "2026-12-28", name: "Daniel Cho" });
  });

  it.each([
    [
      "pt",
      "Matrícula,Nome completo,E-mail corporativo,Setor,Data de admissão\n0012,Ana Souza,ana@ipe.example,Recepção,04/03/2026",
    ],
    [
      "ja",
      "社員番号,氏名,メールアドレス,部署,入社日\n0012,Ana Souza,ana@ipe.example,Recepção,2026-03-04",
    ],
    [
      "pl",
      "Nr pracownika,Imię i nazwisko,E-mail służbowy,Dział,Data zatrudnienia\n0012,Ana Souza,ana@ipe.example,Recepção,04.03.2026",
    ],
    [
      "two languages",
      "ID / Matrícula,Name / Nombre,Email / Correo,Team / Equipo,Start date / Fecha de ingreso\n0012,Ana Souza,ana@ipe.example,Recepção,4/3/2026",
    ],
  ])("knows the names of columns in %s", async (_language, text) => {
    await expect(readList(text, "BR")).resolves.toMatchObject([
      {
        email: "ana@ipe.example",
        firstDay: "2026-03-04",
        name: "Ana Souza",
        number: "0012",
        teams: ["Recepção"],
      },
    ]);
  });

  it("reads names pasted from anywhere, with no header", async () => {
    await expect(
      readList("Nina Park <nina@finch.example>\nLeo Martins\n\nada.lovelace@finch.example"),
    ).resolves.toMatchObject([
      { email: "nina@finch.example", name: "Nina Park" },
      { email: null, name: "Leo Martins" },
      { email: "ada.lovelace@finch.example", name: "Ada Lovelace" },
    ]);

    await expect(
      readList(
        "Park, Nina;nina@finch.example;Support\nCho, Dan;dan@finch.example;Support\nLee, Bo;bo@finch.example;Shops\nBell, Al;al@finch.example;Shops",
      ),
    ).resolves.toMatchObject([
      { email: "nina@finch.example", name: "Nina Park", teams: ["Support"] },
      { name: "Dan Cho" },
      { name: "Bo Lee" },
      { name: "Al Bell", teams: ["Shops"] },
    ]);
  });

  it("reads addresses with numbers in them beside names alone", async () => {
    await expect(
      readList("Beto Lima, beto2@ipe.example\nCamila Rocha\nDavi Souza <davi.77@ipe.example>"),
    ).resolves.toMatchObject([
      { email: "beto2@ipe.example", name: "Beto Lima" },
      { email: null, name: "Camila Rocha" },
      { email: "davi.77@ipe.example", name: "Davi Souza" },
    ]);
  });

  it.each([
    [
      "Nina Park <nina@finch.example>, Leo Martins <leo@finch.example>",
      ["Nina Park", "Leo Martins"],
    ],
    ["Nina Park, nina@finch.example; Leo Martins, leo@finch.example", ["Nina Park", "Leo Martins"]],
    ["Nina Park, Leo Martins, Ada Cole", ["Nina Park", "Leo Martins", "Ada Cole"]],
    ["nina@finch.example, leo@finch.example, Ada Cole", ["Nina", "Leo", "Ada Cole"]],
    ["Nina Park, nina@finch.example", ["Nina Park"]],
  ])("reads everybody in one line: %s", async (line, names) => {
    const people = await readList(line);

    expect(people.map(({ name }) => name)).toStrictEqual(names);
  });

  it("never takes a column nobody asked for, such as pay", async () => {
    const people = await readList(
      "Name,Salary band,CPF\nNina Park,Senior,123.456\nLeo Martins,Lead,456.789",
    );

    expect(JSON.stringify(people)).not.toMatch(/Senior|123/u);
  });

  it("offers the team at the end of a line as a new one, and takes nobody's into a name", async () => {
    const line = "Bea Morgan, bea2@finch.example, Shops";

    await expect(readList(line, "US", ["Shops"])).resolves.toMatchObject([
      { email: "bea2@finch.example", name: "Bea Morgan", teams: ["Shops"], unread: null },
    ]);

    expect(planList({ known: [], listed: await readList(line) })).toMatchObject({
      added: [{ name: "Bea Morgan", teams: ["Shops"] }],
      newTeams: [{ lines: ["0"], name: "Shops" }],
      unread: { hasColumns: false, words: [] },
    });

    const mixed = await readList(
      [
        "Júlia Ferreira",
        "Wesley Santos",
        "Roberto Nascimento, roberto@ipe.example, Empilhadeira",
        "Cida Alves, Recepção",
        "caio@ipe.example, Vendas",
        "Lima, José, jose@ipe.example, Empilhadeira",
      ].join("\n"),
    );

    expect(mixed.map(({ email, name, teams: [team = null] }) => [name, email, team])).toStrictEqual(
      [
        ["Júlia Ferreira", null, null],
        ["Wesley Santos", null, null],
        ["Roberto Nascimento", "roberto@ipe.example", "Empilhadeira"],
        ["Cida Alves", null, "Recepção"],
        ["Caio", "caio@ipe.example", "Vendas"],
        ["José Lima", "jose@ipe.example", "Empilhadeira"],
      ],
    );
  });

  // As the empty field shows it in each language (`apps/teams/messages`).
  it.each([
    ["de", "Nina Becker, nina@unternehmen.de, Vertrieb\nLeon Hoffmann, leon@unternehmen.de"],
    ["en", "Nina Park, nina@company.com, Sales\nLeo Martins, leo@company.com"],
    ["es", "Ana Torres, ana@empresa.com, Ventas\nLuis Ramírez, luis@empresa.com"],
    ["fr", "Nina Morel, nina@entreprise.com, Ventes\nLéo Martin, leo@entreprise.com"],
    ["it", "Giulia Rossi, giulia@azienda.it, Vendite\nMarco Bianchi, marco@azienda.it"],
    ["ja", "佐藤 美咲, misaki@company.com, 営業\n田中 健太, kenta@company.com"],
    ["ko", "박지은, jieun@company.com, 영업팀\n이민준, minjun@company.com"],
    ["pl", "Anna Nowak, anna@firma.pl, Sprzedaż\nPiotr Kowalski, piotr@firma.pl"],
    ["pt", "Ana Souza, ana@empresa.com, Vendas\nLeo Martins, leo@empresa.com"],
    ["tr", "Elif Yılmaz, elif@sirket.com, Satış\nMert Demir, mert@sirket.com"],
  ])("reads the box's own example whole, in %s", async (_language, example) => {
    const listed = await readList(example);
    const { added, newTeams, unread } = planList({ known: [], listed });

    const [[name, email, team], [other, otherEmail]] = example
      .split("\n")
      .map((line) => line.split(", ")) as [string[], string[]];

    expect(added.map((person) => [person.name, person.email, person.teams])).toStrictEqual([
      [name, email, [team]],
      [other, otherEmail, []],
    ]);

    expect(newTeams.map((made) => made.name)).toStrictEqual([team]);
    expect(unread).toStrictEqual({ columns: [], days: [], hasColumns: false, words: [] });
  });

  it("reads a sheet about training as its people alone: no title, no header and no note is anybody", async () => {
    const listed = await readList(
      [
        "Lakeside PT – staff training log 2025 (Priya);;;",
        ";;;",
        "Name;Job;HIPAA;notes",
        "Weiss, Alan DPT;owner;3/4/25;does it at his other clinic",
        "Priya Raman;office mgr;3/4/2025;",
        "ortega tomas;;;duplicate??",
      ].join("\n"),
    );

    expect(listed.map(({ name, teams: [team = null] }) => [name, team])).toStrictEqual([
      ["Alan DPT Weiss", null],
      ["Priya Raman", null],
      ["Ortega Tomas", null],
    ]);

    await expect(
      readList("Name,Contact\nNina Park,nina@finch.example\nLeo Martins,"),
    ).resolves.toMatchObject([{ email: "nina@finch.example" }, { name: "Leo Martins" }]);
  });

  it.each([
    [
      "Nina Park, Worker\nLeo Martins, Picker\nAda Cole, Driver",
      ["Nina Park", "Leo Martins", "Ada Cole"],
    ],
    ["Nina Park, Manager, Office\nLeo Martins, Cook, Kitchen", ["Nina Park", "Leo Martins"]],
    ["Ada Cole\nNina Park, Mail\nLeo Martins, Mail", ["Ada Cole", "Nina Park", "Leo Martins"]],
  ])("takes what somebody does for no header: %s", async (text, names) => {
    const listed = await readList(text);

    expect(listed.map(({ name }) => name)).toStrictEqual(names);
  });

  it("reads the day somebody starts however it's written, and never as a team", async () => {
    const listed = await readList(
      [
        "Joshua Reed, josh@finch.example, 4 January",
        "Marek Nowak, marek@finch.example, starts Monday",
        "Ada Obi, ada@finch.example, 11/01/2027",
        "Tom Baker, tom@finch.example, 14 December 2026",
      ].join("\n"),
      "GB",
    );

    expect(listed.map(({ firstDay }) => firstDay)).toStrictEqual([
      "2027-01-04",
      "2026-12-28",
      "2027-01-11",
      "2026-12-14",
    ]);

    expect(listed.filter(({ teams, unread }) => teams.length > 0 || unread)).toStrictEqual([]);
  });

  it.each([
    ["Bia Lima, bia@a.example, 4 de janeiro", "2027-01-04"],
    ["Bia Lima, bia@a.example, começa segunda-feira", "2026-12-28"],
    ["Ana Ruiz, ana@a.example, 4 de enero", "2027-01-04"],
    ["Jan Kowal, jan@a.example, poniedziałek", "2026-12-28"],
  ])("reads %s", async (line, day) => {
    const [person] = await readList(line, "BR");

    expect(person).toMatchObject({ firstDay: day, teams: [] });
  });

  it("says which sheet each line came from, and puts one person of two sheets in both teams", () => {
    const listed = readPeopleSheets(
      [
        {
          name: "Shop",
          rows: [
            ["Name", "Email"],
            ["Nina Park", "nina@a.example"],
            ["Leo Martins", ""],
            ["Bo Li", ""],
            ["Bo Li", ""],
          ],
        },
        {
          name: "Kitchen",
          rows: [
            ["Name", "Team"],
            ["Nina Park", "Cooks"],
            ["Ada Cole", "Cooks"],
            ["Bo Li", "Cooks"],
          ],
        },
        { name: "To do", rows: [["Call the bank"], ["Buy gloves"]] },
      ],
      { country: "US", today: TODAY },
    );

    expect(
      listed.map(({ email, name, sheet, teams: [team = null] }) => [name, email, team, sheet]),
    ).toStrictEqual([
      ["Nina Park", "nina@a.example", "Shop", "Shop"],
      ["Leo Martins", null, "Shop", "Shop"],
      ["Bo Li", null, "Shop", "Shop"],
      ["Bo Li", null, "Shop", "Shop"],
      ["Nina Park", null, "Cooks", "Kitchen"],
      ["Ada Cole", null, "Cooks", "Kitchen"],
      ["Bo Li", null, "Cooks", "Kitchen"],
    ]);

    const { added, doubts } = planList({ known: [], listed });

    expect(doubts).toStrictEqual([]);

    expect(added.map(({ name, teams }) => [name, teams])).toStrictEqual([
      ["Nina Park", ["Shop", "Cooks"]],
      ["Leo Martins", ["Shop"]],
      ["Bo Li", ["Shop", "Cooks"]],
      ["Ada Cole", ["Cooks"]],
    ]);
  });

  it.each([
    ["Name,Email\nPaul Novak,paul@finch\nRaj Patel,", "paul@finch"],
    ["Name,Email\nPaul Novak,paul.finch.example\nRaj Patel,none", "paul.finch.example"],
    ["Paul Novak, paul@finch", "paul@finch"],
    ["Paul Novak paul@finch,example", "paul@finch"],
    ["Raj Patel\nPaul Novak <paul@finch>", "paul@finch"],
  ])("says an email is mistyped, and not that there's none: %s", async (text, email) => {
    const plan = planList({ known: [], listed: await readList(text) });

    expect(plan.mistyped).toStrictEqual([{ email, name: "Paul Novak" }]);
    expect(plan.added.every((person) => person.email === null)).toBe(true);
  });

  const ada = known({ email: "ada@finch.example", id: "ada", name: "Ada Bell" });
  const leo = known({ email: "leo@finch.example", id: "leo", name: "Leo Martins" });

  const read = (file: ReadSheets) =>
    readDropped(file, { country: "US", known: [ada, leo], today: TODAY });

  it.each([{ header: [["Name", "Email"]] }, { header: [] }])(
    "reads every sheet of a workbook with one for each branch: $header",
    async ({ header }) => {
      const branches = Array.from({ length: 40 }, (_, index) => ({
        name: `Branch ${index + 1}`,
        rows: [...header, [`Ed Green${"abcdefghij"[index % 10]}`, `p${index}@finch.example`]],
      }));

      const last = [
        ...header,
        ["Ada Bell", "ada@finch.example"],
        ["Phil Jones", "phil@finch.example"],
      ];

      const file = await openTabs([...branches, { name: "Branch 41", rows: last }]);
      const dropped = read(file);

      expect(dropped.listed).toHaveLength(42);

      expect(planList({ known: [ada, leo], ...dropped }).missing).toStrictEqual([
        { id: "leo", name: "Leo Martins" },
      ]);
    },
  );

  it("reads what's far to the right, and refuses more than it can read whole", async () => {
    const days = Array.from({ length: 120 }, (_, index) => `Day ${index + 1}`);

    const wide = [
      ["Name", ...days, "Email"],
      ["Ada Bell", ...days.map(() => ""), "ada@finch.example"],
    ];

    expect(read(await openTabs([{ name: "Rota", rows: wide }])).listed).toMatchObject([
      { email: "ada@finch.example", name: "Ada Bell" },
    ]);

    const many = Array.from({ length: 3001 }, (_, index) => [`Ed Green${index}`]);

    await expect(
      openTabs([
        { name: "One", rows: many },
        { name: "Two", rows: many },
      ]),
    ).rejects.toThrow(ListTooLongError);

    await expect(
      openTabs([{ name: "Wide", rows: [Array.from({ length: 401 }, () => "Ada")] }]),
    ).rejects.toThrow(ListTooLongError);

    await expect(readPastedRows([...many, ...many].join("\n"))).rejects.toThrow(ListTooLongError);

    await expect(readPastedRows(`${"Ada Bell, ".repeat(6001)}Leo Martins`)).rejects.toThrow(
      ListTooLongError,
    );
  });

  it("never says somebody is missing who's written where nobody was read, and names it", async () => {
    const dropped = read(
      await openTabs([
        {
          name: "Shop",
          rows: [
            ["Name", "Email"],
            ["Nina Park", "nina@finch.example"],
          ],
        },
        { name: "Notes", rows: [["Leo Martins is back on Monday"], ["Ask Ana for the keys"]] },
      ]),
    );

    expect(dropped.listed.map(({ name }) => name)).toStrictEqual(["Nina Park"]);

    expect(planList({ known: [ada, leo], ...dropped })).toMatchObject({
      missing: [{ id: "ada" }],
      unread: { words: ["Notes", "Leo Martins"] },
    });
  });

  it.each(["scan-with-number.pdf", "picture.docx", "people.pdf", "people.docx"])(
    "never says who isn't in a document, which may name them in a picture: %s",
    async (name) => {
      const dropped = read(foundFile(await readFileRows(await openFixture(name))));

      expect(dropped.listed.length).toBeGreaterThan(0);
      expect(planList({ known: [ada, leo], ...dropped }).missing).toStrictEqual([]);
    },
  );

  it("reads the lines around a table of a document too", async () => {
    const table = [
      ["Nina Park", "nina@finch.example"],
      ["Bo Lee", "bo@finch.example"],
    ];

    const bytes = makeDocument(
      `${wordLine("Our people")}<w:tbl>${table.map((cells) => wordRow(cells)).join("")}</w:tbl>${wordLine("Joined since:")}${wordLine("Ada Bell ada@finch.example")}${wordLine("Leo Martins leo@finch.example")}`,
    );

    const file = foundFile(await readFileRows({ bytes, contentType: DOCX_CONTENT_TYPE }));

    const plan = planList({ known: [ada, leo], ...read(file) });

    expect(plan.added.map(({ name }) => name)).toStrictEqual(["Nina Park", "Bo Lee"]);
    expect(plan).toMatchObject({ missing: [], unread: { words: ["Our people", "Joined since:"] } });
  });

  it("puts people in the team their tab is named after, and in none for a tab nobody named", async () => {
    await expect(
      teamsOf([
        tab("Boa Vista - Recepção", ["Bruna Reis", "Caio Melo"]),
        tab("Olinda - Triagem", ["Davi Rocha", "Bruna Reis"]),
        tab("Planilha3", ["Edu Prado", "Fabi Nunes"]),
      ]),
    ).resolves.toStrictEqual([
      ["Bruna Reis", "Boa Vista - Recepção"],
      ["Caio Melo", "Boa Vista - Recepção"],
      ["Davi Rocha", "Olinda - Triagem"],
      ["Bruna Reis", "Olinda - Triagem"],
      ["Edu Prado", null],
      ["Fabi Nunes", null],
    ]);

    // One sheet of people says nothing of their teams, and neither does a month or the same people on every tab.
    await expect(teamsOf([tab("Equipe 2026", ["Bruna Reis"])])).resolves.toStrictEqual([
      ["Bruna Reis", null],
    ]);

    await expect(
      teamsOf([
        tab("Janeiro", ["Bruna Reis", "Caio Melo"]),
        tab("Fevereiro", ["Bruna Reis", "Davi Rocha"]),
      ]),
    ).resolves.toStrictEqual([
      ["Bruna Reis", null],
      ["Caio Melo", null],
      ["Bruna Reis", null],
      ["Davi Rocha", null],
    ]);

    await expect(
      teamsOf([
        tab("Boa Vista", ["Ana Dias", "Bia Lima", "Caio Melo", "Davi Rocha", "Edu Prado"]),
        tab("Olinda", ["Ana Dias", "Bia Lima", "Caio Melo", "Davi Rocha", "Fabi Nunes"]),
      ]).then((people) => people.map(([, team]) => team)),
    ).resolves.toStrictEqual([
      ...Array.from({ length: 5 }, () => "Boa Vista"),
      ...Array.from({ length: 5 }, () => "Olinda"),
    ]);

    await expect(
      teamsOf([
        tab("Férias", ["Bruna Reis", "Caio Melo"]),
        tab("Ponto", ["Caio Melo", "Bruna Reis"]),
      ]),
    ).resolves.toStrictEqual([
      ["Bruna Reis", null],
      ["Caio Melo", null],
      ["Caio Melo", null],
      ["Bruna Reis", null],
    ]);

    // The same names, and another Bruna.
    await expect(
      teamsOf([withEmail("Boa Vista", "bruna@a.example"), withEmail("Olinda", "reis@a.example")]),
    ).resolves.toStrictEqual([
      ["Bruna Reis", "Boa Vista"],
      ["Caio Melo", "Boa Vista"],
      ["Bruna Reis", "Olinda"],
      ["Caio Melo", "Olinda"],
    ]);
  });

  it("knows a tab that says a time, in our ten languages, from one that says a team", () => {
    const times = [
      "Janeiro",
      "Januar 2026",
      "Jan 26",
      "enero de 2026",
      "Février",
      "2025-2026",
      "2026-01",
      "01.02.2026",
      "März",
      "gennaio 2026",
      "Ocak 2026",
      "styczeń",
      "stycznia 2026",
      "1月",
      "2026年1月",
      "2026년 1월",
      "Q1",
      "Q3 2026",
      "T2",
      "3º trimestre",
      "1er trimestre 2026",
      "2. Quartal",
      "IV kwartał",
      "1. çeyrek",
      "第1四半期",
      "1분기",
    ];

    const teams = [
      "Boa Vista - Recepção",
      "Olinda",
      "Loja 2",
      "Shop 114",
      "Team May",
      "Lager",
      "営業部",
      "A1",
    ];

    expect(times.filter((name) => !isTime(name))).toStrictEqual([]);
    expect(teams.filter((name) => isTime(name) || isUnnamedSheet(name))).toStrictEqual([]);

    expect(
      ["Planilha1", "Tabelle1", "Sheet1 (2)", "2026"].every((name) => isUnnamedSheet(name)),
    ).toBe(true);
  });

  it("lets whoever leads one of somebody's teams lead that one alone", async () => {
    const tabs = [
      { name: "Boa Vista", rows: ledBy("Ana Reis", ["Sérgio Melo", "Caio Dias", "Davi Nunes"]) },
      { name: "Olinda", rows: ledBy("Bia Lima", ["Sérgio Melo", "Eva Prado", "Gil Rocha"]) },
    ];

    const { listed } = readDropped(await openTabs(tabs), {
      country: "BR",
      known: [],
      today: TODAY,
    });

    const managers = [
      known({ id: "ana", name: "Ana Reis" }),
      known({ id: "bia", name: "Bia Lima" }),
    ];

    const plan = planList({ known: managers, listed });

    expect(plan.added[0]).toMatchObject({ name: "Sérgio Melo", teams: ["Boa Vista", "Olinda"] });

    expect(plan.leads).toMatchObject([
      { lead: "Ana Reis", team: "Boa Vista" },
      { lead: "Bia Lima", team: "Olinda" },
    ]);
  });

  it("takes two lines of one name for one person only when nothing disagrees, on one tab as on two", async () => {
    const isOne = { asks: [], teams: [["North", "South"]] };
    const isAsked = { asks: [false], teams: [["North"], ["South"]] };

    const cases: [string, [string, string], typeof isOne | typeof isAsked][] = [
      ["Email", ["", ""], isOne],
      ["Email", ["sam@a.example", ""], isOne],
      ["Email", ["sam@a.example", "sam@a.example"], isOne],
      ["Start date", ["2026-02-01", "2026-02-01"], isOne],
      ["Phone", ["+1 415 555 0134", "415-555-0134"], isOne],
      ["Email,Start date", ["sam@a.example,2026-02-01", "sam@a.example,2026-06-01"], isOne],
      ["Email", ["sam@a.example", "lee@a.example"], isAsked],
      ["Start date", ["2026-02-01", "2026-06-01"], isAsked],
      ["Employee ID", ["1041", "1042"], isAsked],
      ["Phone", ["415-555-0134", "415-555-0177"], isAsked],
      ["Email,Start date", ["sam@a.example,2026-02-01", ",2026-06-01"], isAsked],
    ];

    const plans = await Promise.all(cases.map(([columns, said]) => planBothWays(columns, said)));

    expect(plans).toStrictEqual(cases.map((one) => [one[2], one[2]]));
  });

  it("asks about a line that could be either of two people, whichever comes first", async () => {
    const lines = ["Sam Lee,North,2026-02-01", "Sam Lee,South,", "Sam Lee,West,2026-06-01"];
    const orders = [lines, lines.toReversed(), [lines[1], lines[0], lines[2]]];

    const plans = await Promise.all(
      orders.map(async (order) => {
        const listed = await readList(["Name,Team,Start date", ...order].join("\n"));
        const { added, doubts } = planList({ known: [], listed });

        return [added.length, doubts.map(({ isLikely }) => isLikely)];
      }),
    );

    expect(plans).toStrictEqual(orders.map(() => [3, [false, false]]));
  });

  it("goes by a column of teams when there is one, whatever the tabs are called", async () => {
    await expect(
      teamsOf([
        {
          name: "Janeiro",
          rows: [
            ["Nome", "Equipe"],
            ["Bruna Reis", "Recepção"],
          ],
        },
        {
          name: "Olinda",
          rows: [
            ["Nome", "Equipe"],
            ["Davi Rocha", "Triagem"],
          ],
        },
      ]),
    ).resolves.toStrictEqual([
      ["Bruna Reis", "Recepção"],
      ["Davi Rocha", "Triagem"],
    ]);
  });

  it("takes no phone number for a part of a name", async () => {
    const people = await readList("Marco 718 555 0188\nAna Cruz (718) 555-0190, ana@finch.example");

    expect(people.map(({ email, name }) => [name, email])).toStrictEqual([
      ["Marco", null],
      ["Ana Cruz", "ana@finch.example"],
    ]);
  });

  it("names the columns it didn't use, and what isn't a day", async () => {
    const { days, columns } = planList({
      known: [],
      ...read({
        isWhole: true,
        sheets: [
          {
            name: null,
            rows: [
              ["Name", "Start date", "Birth date", "Notes"],
              ["Nina Park", "31/02/2024", "03/01/1965", ""],
              ["Leo Martins", "2026-03-02", "04/02/1971", ""],
            ],
          },
        ],
      }),
    }).unread;

    expect(columns).toStrictEqual(["Birth date"]);
    expect(days).toStrictEqual([{ day: "31/02/2024", name: "Nina Park" }]);
  });

  it("finds nobody in a file about something else", async () => {
    await expect(readList("Q1,Q2\n10,20\n30,40")).resolves.toStrictEqual([]);
  });
});

function known(attrs: Partial<KnownPerson> & Pick<KnownPerson, "id" | "name">): KnownPerson {
  return {
    email: null,
    firstDay: null,
    fromList: true,
    hasCome: true,
    isFixed: false,
    language: null,
    leads: [],
    number: null,
    place: null,
    teams: [],
    ...attrs,
  };
}

/** With the answers its page starts with. */
async function planOf(lines: string[], team: KnownPerson[]) {
  const listed = await readList(["Name,Start date,Email,Team", ...lines].join("\n"));
  const { doubts } = planList({ known: team, listed });
  const answers = Object.fromEntries(doubts.map(({ id, isLikely }) => [id, isLikely]));
  return planList({ answers, known: team, listed });
}

describe("what a list would do", () => {
  it("asks only whether two alike are one person, and never joins them by itself", async () => {
    const listed = await readList(FINCH);
    const plan = planList({ known: [], listed });

    expect(plan).toMatchObject({
      doubts: [
        {
          first: { name: "Daniel Cho", team: "Drivers" },
          second: { name: "Dan Cho", team: "Warehouse" },
        },
      ],
      newTeams: [
        { lines: ["0", "3"], name: "Support" },
        { lines: ["1"], name: "Drivers" },
        { lines: ["2"], name: "Warehouse" },
        { lines: ["3"], name: "Shops" },
      ],
    });

    expect(plan.added).toHaveLength(4);

    expect(plan.added.find(({ name }) => name === "Marcus Lee")?.teams).toStrictEqual([
      "Support",
      "Shops",
    ]);

    const [doubt] = plan.doubts;
    const joined = planList({ answers: { [doubt?.id ?? ""]: true }, known: [], listed });

    expect(joined.added).toHaveLength(3);
    expect(plan.added.map(({ rows }) => rows[0])).toContain(doubt?.row);

    expect(joined.added.find(({ name }) => name === "Daniel Cho")?.teams).toStrictEqual([
      "Drivers",
      "Warehouse",
    ]);
  });

  it("asks about one name with an email each, and about one email for two names", async () => {
    const two = await readList(
      "Name,Email\nMaria Silva,maria1@a.example\nMaria Silva,maria2@a.example\nShop One,shop@a.example\nShop Two,shop@a.example",
    );

    const plan = planList({ known: [], listed: two });

    expect(plan.added).toHaveLength(4);

    expect(plan.doubts).toMatchObject([
      { first: { name: "Maria Silva" }, isLikely: false, second: { name: "Maria Silva" } },
      { first: { name: "Shop One" }, isLikely: false, second: { name: "Shop Two" } },
    ]);

    expect(plan.added.map(({ email }) => email)).toStrictEqual([
      "maria1@a.example",
      "maria2@a.example",
      "shop@a.example",
      null,
    ]);
  });

  it("asks about a team that's almost another, and never about two that are only numbered or lettered", async () => {
    const listed = await readList(
      [
        "Name,Email,Team",
        "Ana Chen,ana@a.example,Suport",
        "Ben Diaz,ben@a.example,Support",
        "Cora Ito,cora@a.example,Frontdesk",
        "Dev Rao,dev@a.example,Shop 114",
        "Eli Fox,eli@a.example,Shop B",
        "Fay Lin,fay@a.example,Wharehouse",
        "Gus Orr,gus@a.example,Warehouse",
        "Hana Poe,hana@a.example,Warehouse",
        "Ian Roe,ian@a.example,West Coast",
      ].join("\n"),
    );

    const teams = ["Support", "Front desk", "Shop 115", "Shop A", "East Coast"];
    const plan = planList({ known: [], listed, teams });

    expect(plan.teamDoubts.map(({ people, sameAs, team }) => [team, sameAs, people])).toStrictEqual(
      [
        ["Suport", "Support", ["Ana Chen"]],
        ["Frontdesk", "Front desk", ["Cora Ito"]],
        ["Wharehouse", "Warehouse", ["Fay Lin"]],
      ],
    );

    const teamOf = (answers: Record<string, boolean>, name: string) =>
      planList({ answers, known: [], listed, teams }).added.find((one) => one.name === name)?.teams;

    const yes = Object.fromEntries(plan.teamDoubts.map(({ id }) => [id, true]));

    expect(teamOf({}, "Ana Chen")).toStrictEqual(["Suport"]);
    expect(teamOf(yes, "Ana Chen")).toStrictEqual(["Support"]);
    expect(teamOf(yes, "Fay Lin")).toStrictEqual(["Warehouse"]);

    const { newTeams } = planList({ answers: yes, known: [], listed, teams });

    expect(newTeams.map(({ name }) => name)).toStrictEqual([
      "Shop 114",
      "Shop B",
      "Warehouse",
      "West Coast",
    ]);
  });

  it("adds nobody whose line was taken out, and no team nobody is left in", async () => {
    const listed = await readList(
      "Name,Email,Team\nAna Chen,ana@a.example,Bar\nBen Diaz,ben@a.example,Kitchen\nCora Ito,cora@a.example,Bar",
    );

    const team = [known({ email: "cora@a.example", id: "cora", name: "Cora Ito" })];
    const whole = planList({ known: team, listed });

    expect(whole.newTeams).toStrictEqual([
      { id: "new:bar", lines: ["0", "cora"], name: "Bar" },
      { id: "new:kitchen", lines: ["1"], name: "Kitchen" },
    ]);

    expect(planList({ known: team, listed, out: ["1", "cora", "new:bar"] })).toMatchObject({
      added: [{ name: "Ana Chen", teams: [] }],
      changed: [],
      newTeams: [],
    });
  });

  it("asks who left only of a file, or of names that hold most of who was listed", async () => {
    const names = ["Ana Chen", "Ben Diaz", "Cora Ito", "Dev Rao", "Eli Fox"];
    const before = names.map((name) => known({ id: name, name }));

    const askedOf = async (pasted: readonly string[], isFile: boolean) => {
      const listed = await readList(["Name", ...pasted].join("\n"));

      const plan = planList({
        answers: Object.fromEntries(pasted.map((name, row) => [`${name}-${row}`, true])),
        isFile,
        known: before,
        listed,
      });

      return plan.missing.map(({ name }) => name);
    };

    await expect(askedOf(["Mia Sol", "Ivo Park"], false)).resolves.toStrictEqual([]);
    await expect(askedOf(["Mia Sol"], true)).resolves.toStrictEqual(names);
    await expect(askedOf(names.slice(0, 2), false)).resolves.toStrictEqual([]);
    await expect(askedOf(names.slice(0, 3), false)).resolves.toStrictEqual(["Dev Rao", "Eli Fox"]);
  });

  it("starts with a yes only for somebody of one whole name with nothing against it", async () => {
    const plan = planList({
      known: [
        known({ email: "nina@a.example", id: "nina", name: "Nina Park" }),
        known({ email: "leo@a.example", id: "leo", name: "Leo Martins" }),
        known({ id: "bo", name: "Bo" }),
      ],
      listed: await readList("Name,Email\nnina park,\nLeo Martins,leo@home.example\nBo,"),
    });

    expect(plan.doubts.map(({ isLikely, knownId }) => [knownId, isLikely])).toStrictEqual([
      ["nina", true],
      ["leo", false],
      ["bo", false],
    ]);
  });

  it("asks about a slip in a last name of somebody who's there, and about nobody else", async () => {
    const listed = await readList("Tom Beker\nMaria Silva\nBo Li\nAna Souza");

    const plan = planList({
      known: [
        known({ email: "tom@a.example", id: "tom", name: "Tom Becker" }),
        known({ id: "mario", name: "Mario Silva" }),
        known({ id: "bo", name: "Bo Lu" }),
        known({ id: "ana", name: "Ana Rocha" }),
      ],
      listed,
    });

    expect(plan.doubts).toMatchObject([
      { first: { name: "Tom Becker" }, knownId: "tom", second: { name: "Tom Beker" } },
    ]);
  });

  it("shows only what changes the second time", async () => {
    const listed = await readList(FINCH);

    const plan = planList({
      known: [
        known({
          email: "nina.park@finch.example",
          firstDay: "2026-03-02",
          id: "nina",
          name: "Nina Park",
          teams: ["support"],
        }),
        known({
          email: "marcus@finch.example",
          id: "marcus",
          name: "Marcus Lee",
          teams: ["Support"],
        }),
        known({ id: "paula", name: "Paula Reyes" }),
        known({ fromList: false, id: "maya", name: "Maya Torres" }),
        known({ id: "daniel", name: "Daniel Cho", teams: ["Drivers"] }),
      ],
      listed,
    });

    expect(plan).toMatchObject({
      changed: [{ id: "marcus", teams: ["Support", "Shops"] }],
      missing: [{ id: "paula" }, { id: "daniel" }],
      same: 1,
    });

    expect(plan.doubts).toContainEqual(
      expect.objectContaining({ id: "daniel-1", knownId: "daniel" }),
    );
  });

  it("puts right the email of somebody who never came in, and never one somebody signs in with", async () => {
    const plan = planList({
      known: [
        known({
          email: "nin@finch.example",
          hasCome: false,
          id: "nina",
          name: "Nina Park",
          number: "7",
        }),
        known({ email: "leo@home.example", id: "leo", name: "Leo Martins", number: "8" }),
      ],
      listed: await readList(
        "Employee number,Name,Email\n7,Nina Park,nina@finch.example\n8,Leo Martins,leo@finch.example",
      ),
    });

    expect(plan).toMatchObject({
      added: [],
      changed: [{ after: { email: "nina@finch.example" }, id: "nina" }],
      doubts: [],
      same: 1,
    });
  });

  it("asks about somebody of one whole name with another email, unless another line is them for sure", async () => {
    const team = [
      known({ email: "ivy@finch.example", id: "ivy", name: "Ivy Stone" }),
      known({ email: "maria@finch.example", id: "maria", name: "Maria Silva" }),
    ];

    const listed = await readList(
      "Name,Email\nIvy Stone,ivy@home.example\nMaria Silva,maria@finch.example\nMaria Silva,maria2@finch.example",
    );

    const plan = planList({ known: team, listed });
    const [, doubt] = plan.doubts;

    expect(plan.doubts).toMatchObject([
      { first: { email: "maria@finch.example" }, second: { email: "maria2@finch.example" } },
      { first: { email: "ivy@finch.example" }, second: { email: "ivy@home.example" } },
    ]);

    expect(plan.added).toHaveLength(2);

    const joined = planList({ answers: { [doubt?.id ?? ""]: true }, known: team, listed });

    expect(joined.added.map(({ email }) => email)).toStrictEqual(["maria2@finch.example"]);
  });

  it("tells two people of one name apart, whichever line comes first and however often the list comes", async () => {
    const north = "Sam Lee,2025-02-01,,North";
    const south = "Sam Lee,2025-06-01,sam@a.example,South";

    const inNorth = known({
      firstDay: "2025-02-01",
      id: "north",
      name: "Sam Lee",
      teams: ["North"],
    });

    const inSouth = known({
      firstDay: "2025-06-01",
      id: "south",
      name: "Sam Lee",
      teams: ["South"],
    });

    const orders = [
      [north, south],
      [south, north],
    ];

    const [onlyNorth, both] = await Promise.all(
      [[inNorth], [inSouth, inNorth]].map((team) =>
        Promise.all(orders.map((lines) => planOf(lines, team))),
      ),
    );

    const isNew = {
      added: [{ email: "sam@a.example", firstDay: "2025-06-01", teams: ["South"] }],
      changed: [],
    };

    const isKnown = {
      added: [],
      changed: [{ after: { email: "sam@a.example" }, id: "south", teams: [] }],
    };

    expect(onlyNorth).toMatchObject([isNew, isNew]);
    expect(both).toMatchObject([isKnown, isKnown]);
  });

  it("asks which of two it is when nothing says so, whatever the order, and starts with neither", async () => {
    const north = known({ id: "north", name: "Sam Lee", number: "1041", teams: ["North"] });
    const south = known({ id: "south", name: "Sam Lee", number: "1042", teams: ["South"] });
    const lines = ["Sam Lee,one@a.example", "Sam Lee,two@a.example"];

    const asksOf = async (said: string[], team: KnownPerson[]) => {
      const listed = await readList(["Name,Email", ...said].join("\n"));
      const { doubts } = planList({ known: team, listed });
      const ofThem = doubts.filter(({ knownId }) => knownId !== null);

      return ofThem
        .map(({ isLikely, knownId, second }) => `${knownId} ${second.email} ${isLikely}`)
        .toSorted();
    };

    const all = [
      "north one@a.example false",
      "north two@a.example false",
      "south one@a.example false",
      "south two@a.example false",
    ];

    await expect(asksOf(lines, [north, south])).resolves.toStrictEqual(all);
    await expect(asksOf(lines.toReversed(), [north, south])).resolves.toStrictEqual(all);
    await expect(asksOf(lines.slice(0, 1), [north, south])).resolves.toHaveLength(2);
    await expect(asksOf(lines, [north])).resolves.toStrictEqual(all.slice(0, 2));

    const listed = await readList(["Name,Email", ...lines].join("\n"));

    expect(
      planList({ answers: { "north-1": true, "south-0": true }, known: [north, south], listed }),
    ).toMatchObject({
      added: [],
      changed: [
        { after: { email: "one@a.example" }, id: "south" },
        { after: { email: "two@a.example" }, id: "north" },
      ],
    });
  });

  it("keeps the address we have of somebody whose two lines are said to be one", async () => {
    const team = [known({ email: "north@a.example", id: "sam", name: "Sam Lee" })];
    const lines = ["Sam Lee,south@a.example", "Sam Lee,north@a.example"];

    const plans = await Promise.all(
      [lines, lines.toReversed()].map(async (said) =>
        planList({
          answers: { "0-1": true },
          known: team,
          listed: await readList(["Name,Email", ...said].join("\n")),
        }),
      ),
    );

    expect(plans).toMatchObject([
      { added: [], changed: [], same: 1 },
      { added: [], changed: [], same: 1 },
    ]);
  });

  it("has somebody lead by what the same list changes of them", async () => {
    const team = [
      known({ id: "tom", leads: ["North"], name: "Tom Tan", teams: ["North"] }),
      known({ email: "ada@a.example", id: "ada", name: "Ada Bell", teams: ["North"] }),
    ];

    const leadsOf = async (lead: string, itsTeam: string) =>
      planList({
        answers: { "tom-1": true },
        known: team,
        listed: await readList(
          `Name,Email,Team,Manager\nAda Bell,ada@a.example,North,${lead}\nTom Tan,tom@a.example,${itsTeam},`,
        ),
      }).leads;

    await expect(leadsOf("tom@a.example", "North")).resolves.toStrictEqual([]);

    // He leaves the team he leads, and the list has him lead it still.
    await expect(leadsOf("tom@a.example", "South")).resolves.toMatchObject([
      { name: "Tom Tan", team: "North" },
    ]);
  });

  it("reads names alone of 5,000 people against 5,000 more before the write that adds them gives up", () => {
    const names = Array.from({ length: 5000 }, (_, index) => `First${index} Last${index % 700}`);

    const plan = planList({
      known: names.map((name, index) => known({ email: `p${index}@a.example`, id: name, name })),
      listed: names.map((name, row) => ({
        email: null,
        firstDay: null,
        language: null,
        lead: null,
        leads: [],
        mistyped: null,
        name,
        notDay: null,
        number: null,
        phone: null,
        place: null,
        row,
        sheet: null,
        teams: [],
        unread: null,
      })),
    });

    expect(plan.doubts.filter(({ knownId }) => knownId)).toHaveLength(5000);
  }, 5000);

  it("keeps what the later of two lines says, once somebody said both are one colleague", async () => {
    const plan = planList({
      answers: { "ana-0": true, "ana-1": true },
      known: [known({ id: "ana", name: "Ana Souza", place: "Shop 1", teams: ["Support"] })],
      listed: await readList(
        "Name,Email,Team,Location\nAna Souza,ana@a.example,Shops,Shop 2\nAna Souza,souza@a.example,Drivers,Shop 1",
      ),
    });

    expect(plan).toMatchObject({
      added: [],
      changed: [{ after: { email: "souza@a.example" }, id: "ana", teams: ["Drivers"] }],
    });

    expect(plan.changed[0]?.after).not.toHaveProperty("place");
  });

  it("changes nothing of somebody only an owner may change", async () => {
    const listed = await readList("Name,Email\nVictor Hale,mine@a.example");

    const plan = planList({
      answers: { "victor-0": true },
      known: [known({ fromList: false, id: "victor", isFixed: true, name: "Victor Hale" })],
      listed,
    });

    expect(plan).toMatchObject({ added: [], changed: [] });
  });

  it("adds nobody twice whose Japanese or Korean name the list writes with a space", async () => {
    const plan = planList({
      known: [
        known({ email: "taro@a.example", id: "taro", name: "山田太郎" }),
        known({ id: "minsu", name: "김민수" }),
      ],
      listed: await readList("Name,Email\n山田 太郎,taro@a.example\n김 민수,"),
    });

    expect(plan).toMatchObject({ added: [{ name: "김 민수" }], changed: [], same: 1 });
    expect(plan.doubts).toMatchObject([{ knownId: "minsu" }]);
  });
});
