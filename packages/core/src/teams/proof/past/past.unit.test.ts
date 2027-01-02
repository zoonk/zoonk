import { describe, expect, it } from "vitest";
import { type NamedTraining, findLikeliest } from "./find-likeliest";
import { planPast, toWho } from "./plan-past";
import { readPast } from "./read-past";

const PEOPLE = [
  { email: "nina@finch.example", id: "nina", name: "Nina Park", number: "1041" },
  { email: "grace@finch.example", id: "grace", name: "Grace Osei", number: null },
  { email: "dan@finch.example", id: "dan", name: "Daniel Cho", number: null },
  { email: "lee@finch.example", id: "lee-1", name: "Marcus Lee", number: "7" },
  { email: "marcus@finch.example", id: "lee-2", name: "Marcus Lee", number: "8" },
];

const suggestFrom = (places: readonly NamedTraining[]) => (title: string | null) =>
  findLikeliest(title, places);

const PLACES = [
  { id: "respect", words: ["Sexual harassment at work, New York", "Respect in the workplace"] },
  { id: "forklifts", words: ["Forklifts"] },
];

function line(name: string, attrs: object = {}) {
  return {
    doneOn: "2026-03-14",
    email: null,
    isTaken: true,
    name,
    number: null,
    personId: null,
    teacher: null,
    training: "Respect in the workplace 2026",
    unclear: null,
    validUntil: null,
    ...attrs,
  };
}

const TODAY = "2026-12-24";

function readRows(rows: string[][], country: string) {
  return readPast([{ name: null, rows }], { country, today: TODAY });
}

describe(readPast, () => {
  it("reads who, what and when from under a title and headers in any of our languages", () => {
    const list = readRows(
      [
        ["Móveis Araucária · Treinamentos 2025", "", "", "", ""],
        ["Matrícula", "Nome", "Treinamento", "Data de conclusão", "Validade"],
        ["1041", "PARK, NINA", "NR-35 Trabalho em altura", "03/04/2025", "03/04/2027"],
        ["", "Osei, Grace", "NR-35 Trabalho em altura", "25/04/2025", ""],
        ["", "Total", "2", "", ""],
      ],
      "BR",
    );

    expect(list?.lines).toStrictEqual([
      {
        doneOn: "2025-04-03",
        email: null,
        isTaken: true,
        name: "Nina Park",
        number: "1041",
        teacher: null,
        training: "NR-35 Trabalho em altura",
        unclear: null,
        validUntil: "2027-04-03",
      },
      expect.objectContaining({ doneOn: "2025-04-25", name: "Grace Osei", validUntil: null }),
    ]);
  });

  it("reads a pasted list with nothing over it, as our own example shows one", () => {
    const list = readRows(
      [
        ["Nina Park", "First aid", "14/03/2026"],
        ["Grace Osei", "Forklifts", "04/11/2025", "04/11/2028"],
        ["Daniel Cho", "Forklifts", "02/10/2025"],
        ["Marcus Lee", "Forklifts", "soon"],
        ["Priya Raman", "Forklifts", "14/03/2062"],
        ["Omar Haddad", "Forklifts", "14/03/2026", "14/03/2009"],
      ],
      "US",
    );

    expect(
      list?.lines.map(({ doneOn, name, training, validUntil }) => [
        name,
        training,
        doneOn,
        validUntil,
      ]),
    ).toStrictEqual([
      ["Nina Park", "First aid", "2026-03-14", null],
      ["Grace Osei", "Forklifts", "2025-11-04", "2028-11-04"],
      ["Daniel Cho", "Forklifts", "2025-10-02", null],
      ["Marcus Lee", "Forklifts", null, null],
      ["Priya Raman", "Forklifts", null, null],
      ["Omar Haddad", "Forklifts", "2026-03-14", null],
    ]);
  });

  it("is about one training when no column names any, and nobody’s when none names people", () => {
    expect(
      readRows(
        [
          ["Employee", "Shift", "Date completed"],
          ["Nina Park", "Nights", "3/14/2026"],
        ],
        "US",
      ),
    ).toMatchObject({ lines: [{ doneOn: "2026-03-14", training: null }], unread: ["Shift"] });

    expect(readRows([["Salary"], ["52000"]], "US")).toBeNull();
  });
});

describe(planPast, () => {
  it("knows who a line is by an email, a number or a name one person has, and asks about the rest once", () => {
    const lines = [
      line("N. Park", { email: "nina@finch.example" }),
      line("grace osei"),
      line("Dan Cho", { training: "Forklift license" }),
      line("Marcus Lee"),
      line("Marcus Lee", { number: "8" }),
      line("Dan Cho"),
      line("Grace Osei", { doneOn: null, isTaken: false, unclear: "soon" }),
      line("Nina Park", { number: "998" }),
      line("Nina Park", { email: "npark@home.example" }),
    ];

    const plan = planPast({ lines, people: PEOPLE, suggest: suggestFrom(PLACES) });

    expect(plan.found.map(({ person }) => person.id)).toStrictEqual(["nina", "grace", "lee-2"]);

    expect(plan).toMatchObject({
      kinds: [{ suggestedId: "respect", takers: [{ line: 0 }, { line: 1 }, { line: 4 }] }],
      strangers: [
        { id: "dan cho", name: "Dan Cho" },
        { id: "marcus lee", name: "Marcus Lee" },
        // One of her name with another number may be somebody who left.
        { id: "nina park:998", name: "Nina Park, 998" },
        { id: "nina park:npark@home.example", name: "Nina Park, npark@home.example" },
      ],
      withoutDay: [
        { name: "Grace Osei", training: "Respect in the workplace 2026", written: "soon" },
      ],
    });

    const said = lines.map((one) => (toWho(one) === "dan cho" ? { ...one, personId: "dan" } : one));

    expect(planPast({ lines: said, people: PEOPLE })).toMatchObject({
      kinds: [{ takers: [{}, {}, {}, { line: 5, personId: "dan" }] }, { takers: [{ line: 2 }] }],
      strangers: [{ id: "marcus lee" }, {}, {}],
    });
  });

  it("finds a Japanese or Korean name and title, with their spaces or without", () => {
    const people = [
      { email: "taro@a.example", id: "taro", name: "山田太郎", number: null },
      { email: "minsu@a.example", id: "minsu", name: "김민수", number: null },
      { email: "sasaki@a.example", id: "sasaki", name: "佐々木", number: null },
    ];

    const places = [
      { id: "respect", words: ["職場のハラスメント防止", "직장 내 괴롭힘 예방"] },
      { id: "fire", words: ["消防訓練", "화재 대피"] },
    ];

    const { found, kinds } = planPast({
      lines: [
        line("山田 太郎", { training: "ハラスメント 防止研修" }),
        line("김 민수", { training: "괴롭힘 예방 교육" }),
        line("佐々木", { training: "消防 訓練" }),
      ],
      people,
      suggest: suggestFrom(places),
    });

    expect(found.map(({ person }) => person.id)).toStrictEqual(["taro", "minsu", "sasaki"]);

    expect(new Map(kinds.map(({ suggestedId, title }) => [title, suggestedId]))).toStrictEqual(
      new Map([
        ["ハラスメント 防止研修", "respect"],
        ["괴롭힘 예방 교육", "respect"],
        ["消防 訓練", "fire"],
      ]),
    );
  });
});
