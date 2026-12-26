import { describe, expect, it } from "vitest";
import { matchColumns } from "./match-columns";
import { type KnownPerson, planList } from "./plan-list";
import { readPeople } from "./read-people";
import { readFileRows, readPastedRows } from "./read-rows";

async function readList(text: string, country = "US", teams: readonly string[] = []) {
  const matched = matchColumns(await readPastedRows(text), { teams });
  return matched ? readPeople(matched, { country }) : [];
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

      await expect(readFileRows({ bytes, contentType: "text/plain" })).resolves.toStrictEqual(
        people,
      );
    },
  );

  it("finds the columns under two rows of headers and copies each line", async () => {
    const people = await readList(FINCH);

    expect(people).toHaveLength(5);

    expect(people[0]).toStrictEqual({
      email: "nina.park@finch.example",
      firstDay: "2026-03-02",
      language: null,
      lead: "Leo Martins",
      mistyped: null,
      name: "Nina Park",
      number: null,
      place: null,
      row: 0,
      team: "Support",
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
        team: "Recepção",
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
      { email: "nina@finch.example", name: "Nina Park", team: "Support" },
      { name: "Dan Cho" },
      { name: "Bo Lee" },
      { name: "Al Bell", team: "Shops" },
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

    expect(planList({ known: [], listed: people }).unread).toStrictEqual({
      hasColumns: true,
      words: [],
    });
  });

  it("puts one line's team in the team, and says what it couldn't place", async () => {
    const line = "Bea Morgan, bea2@finch.example, Shops";

    await expect(readList(line, "US", ["Shops"])).resolves.toMatchObject([
      { email: "bea2@finch.example", name: "Bea Morgan", team: "Shops", unread: null },
    ]);

    const listed = await readList(line);

    expect(listed).toMatchObject([{ name: "Bea Morgan", team: null, unread: "Shops" }]);

    expect(planList({ known: [], listed }).unread).toStrictEqual({
      hasColumns: false,
      words: ["Shops"],
    });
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
    number: null,
    place: null,
    teams: [],
    ...attrs,
  };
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
      newTeams: ["Support", "Drivers", "Warehouse", "Shops"],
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

  it("keeps apart two people with one name and an email each, and one email for two names asks", async () => {
    const two = await readList(
      "Name,Email\nMaria Silva,maria1@a.example\nMaria Silva,maria2@a.example\nShop One,shop@a.example\nShop Two,shop@a.example",
    );

    const plan = planList({ known: [], listed: two });

    expect(plan.added).toHaveLength(4);

    expect(plan.doubts).toMatchObject([
      { first: { name: "Shop One" }, second: { name: "Shop Two" } },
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

    expect(planList({ answers: yes, known: [], listed, teams }).newTeams).toStrictEqual([
      "Shop 114",
      "Shop B",
      "Warehouse",
      "West Coast",
    ]);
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
    const [doubt] = plan.doubts;

    expect(plan.doubts).toMatchObject([
      { first: { email: "ivy@finch.example" }, second: { email: "ivy@home.example" } },
    ]);

    expect(plan.added).toHaveLength(2);

    const joined = planList({ answers: { [doubt?.id ?? ""]: true }, known: team, listed });

    expect(joined.added.map(({ email }) => email)).toStrictEqual(["maria2@finch.example"]);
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
        mistyped: null,
        name,
        number: null,
        place: null,
        row,
        team: null,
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
