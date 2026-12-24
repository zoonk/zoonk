import { describe, expect, it } from "vitest";
import { findPlace } from "../places/find-place";
import { BRAZIL, ENGLAND, MEXICO, TURKEY, UNITED_STATES } from "./_test-utils/ugly-files";
import { writeWorkbook } from "./_test-utils/write-workbook";
import { type Comparable } from "./compare-people";
import { type ListAnswers, NO_ANSWERS } from "./list-contract";
import { type ReadList, readList, readListText } from "./read-list";
import { understandList } from "./understand-list";

const today = "2026-12-23";

function understand({
  answers = {},
  code,
  read,
  ...rest
}: { answers?: Partial<ListAnswers>; code: string; read: ReadList } & Partial<
  Pick<Parameters<typeof understandList>[0], "existing">
>) {
  if (read.status !== "read") {
    throw new Error(`The list is ${read.status}`);
  }

  return understandList({
    ...rest,
    answers: { ...NO_ANSWERS, ...answers },
    place: findPlace({ code }),
    sheets: read.sheets,
    today,
  });
}

type Understood = ReturnType<typeof understand>;

function toFullName({ familyName, givenName }: { familyName: string | null; givenName: string }) {
  return [givenName, familyName].filter(Boolean).join(" ");
}

function showStudents({ adults, students }: Understood) {
  return students.map(({ adults: own, birthDate, classKeys, ...student }) => [
    toFullName(student),
    birthDate,
    classKeys.join(" and "),
    own.map(({ adultId, relation }) => {
      const adult = adults.find(({ id }) => id === adultId);
      const phones = adult?.contacts.map(({ address }) => address) ?? [];
      return [relation, adult && toFullName(adult), ...phones].join(" ");
    }),
  ]);
}

function showDoubts({ doubts }: Understood) {
  return {
    classes: doubts.classes.map(({ name, students }) => [name, students]),
    rows: doubts.rows.map(({ problem, row, value }) => [row, problem, value]),
    samePerson: doubts.samePerson.map(({ id }) => id),
  };
}

describe("lists as school systems export them", () => {
  it("reads one from the United States", async () => {
    const list = understand({ code: "US-OR", read: await readList(UNITED_STATES) });
    const priya = "mother Priya Singh +15035550123";

    expect(showStudents(list)).toStrictEqual([
      ["Maya Singh", "2018-04-09", "3 a", [priya]],
      ["Maya J. Singh", null, "3 a", [priya]],
      ["Arjun Singh", "2015-11-30", "6 a", [priya]],
      [
        "Leonard Vance",
        "2013-02-17",
        "8 b",
        ["father Tom Vance +15035550147 +15035550148", "guardian Renée Vance"],
      ],
      ["Chidi Okafor", "2021-07-02", "k-1", []],
    ]);

    expect(list.students.find(({ calledName }) => calledName)?.calledName).toBe("Leo");
    expect(list.left).toBe(1);
    expect(list.leftOut).toStrictEqual(["Bus Route"]);

    expect(showDoubts(list)).toStrictEqual({
      classes: [],
      rows: [[10, "birthDate", "13/45/2015"]],
      samePerson: ["0.5|0.6"],
    });
  });

  it("reads one from Brazil, with a class on each sheet and the staff on another", async () => {
    const list = understand({ code: "BR", read: await readList(BRAZIL) });
    const joana = "mother Joana dos Santos +5571998123456 +557133214567";

    expect(showStudents(list)).toStrictEqual([
      ["Maria Eduarda dos Santos Albuquerque", "2015-03-09", "6 a", [joana]],
      ["José Conceição de Lima", "2014-11-25", "6 a", ["mother Rosa de Lima +5571997654321"]],
      ["Eduarda Lima", "2015-02-02", "6 a", ["mother Ana Lima"]],
      ["João dos Santos Albuquerque", "2021-05-14", "girassol", [joana]],
    ]);

    expect(list.students[0]?.numbers).toStrictEqual([
      { label: "Cód. INEP", value: "000012345678" },
    ]);

    expect(
      list.staff.map((person) => [
        toFullName(person),
        person.role ?? person.roleText,
        person.teaches,
      ]),
    ).toStrictEqual([
      [
        "Marina Alves",
        "teacher",
        [
          { classKeys: ["6 a"], subjects: ["Matemática"] },
          { classKeys: ["6 a", "girassol"], subjects: ["Ciências"] },
        ],
      ],
      ["Rita Nunes", "office", [{ classKeys: [], subjects: [] }]],
      ["Caio Prado", "Merendeiro", [{ classKeys: [], subjects: [] }]],
    ]);

    expect(list.classes).toStrictEqual([
      { gradeKeys: ["6"], key: "6 a", name: "6º Ano A", shift: "morning" },
      { gradeKeys: [], key: "girassol", name: "Girassol", shift: "afternoon" },
    ]);

    expect(list.leftOut).toStrictEqual(["Religião"]);

    expect(showDoubts(list)).toStrictEqual({
      classes: [["Girassol", 1]],
      rows: [[6, "letter", "Lu?s Carvalho"]],
      samePerson: [],
    });
  });

  it("reads one from Mexico, a web page named .xls with a heading on two lines", async () => {
    const list = understand({ code: "MX", read: await readList(MEXICO) });

    expect(showStudents(list)).toStrictEqual([
      [
        "Ana María López Ramírez",
        "2019-03-09",
        "2 b",
        ["guardian Luis López Peña +525512345678 +525587654321"],
      ],
      ["José de la Cruz Hernández", "2019-04-12", "2 b", ["guardian María Hernández Soto"]],
    ]);

    expect(showDoubts(list).rows).toStrictEqual([[7, "name", "PÉREZ"]]);
  });

  it("reads one from England, a printed report with the heading on each page", async () => {
    const list = understand({ code: "GB", read: await readList(ENGLAND) });

    expect(showStudents(list)).toStrictEqual([
      ["Amelia Bailey", "2017-09-03", "4 oak", []],
      ["Tomos Hughes", "2017-12-21", "4 oak", []],
      ["Persephone Montgomery-Featherstonehaugh", "2018-06-05", "4 oak", []],
      ["Yusuf Khan", "2018-06-06", "4 oak", []],
      ["Yusuf Khan", "2016-07-06", "5 elm", []],
      ["Isla Wright", "2016-11-12", "5 elm", []],
    ]);

    expect(showDoubts(list)).toStrictEqual({ classes: [], rows: [], samePerson: [] });
  });

  it("reads one from a country nobody prepared", async () => {
    const list = understand({ code: "TR", read: await readList(TURKEY) });
    const murat = "guardian Murat Çelik +905327654321";

    expect(showStudents(list)).toStrictEqual([
      ["İpek Işık", "2016-03-09", "5 a", ["guardian Ayşe Işık +905321234567"]],
      ["Deniz Çelik", "2015-12-01", "5 a", [murat]],
      ["Can Çelik", "2013-12-01", "7 b", [murat]],
    ]);

    expect(showDoubts(list)).toStrictEqual({ classes: [], rows: [], samePerson: [] });
  });
});

describe("what a person says about the doubts", () => {
  it("joins two lines, fixes a third and leaves a fourth", async () => {
    const list = understand({
      answers: {
        rows: { "0.10": { birthDate: "2015-04-13" }, "0.9": { skip: true } },
        samePerson: { "0.5|0.6": true },
      },
      code: "US-OR",
      read: await readList(UNITED_STATES),
    });

    expect(list.students.map((student) => [toFullName(student), student.birthDate])).toStrictEqual([
      ["Maya J. Singh", "2018-04-09"],
      ["Arjun Singh", "2015-11-30"],
      ["Leonard Vance", "2013-02-17"],
      ["Ella Novak", "2015-04-13"],
    ]);

    expect(list.unreadPhones).toStrictEqual(["555-0199"]);
  });

  it("gives a class its grade, and a name its letter", async () => {
    const list = understand({
      answers: { classes: { girassol: ["pre-4"] }, rows: { "1.6": { name: "Luís Carvalho" } } },
      code: "BR",
      read: await readList(BRAZIL),
    });

    expect(showDoubts(list)).toStrictEqual({ classes: [], rows: [], samePerson: [] });
    expect(list.students.map((student) => toFullName(student))).toContain("Luís Carvalho");
  });
});

describe("people the school has already", () => {
  const known = {
    birthDate: "2018-04-09",
    classKeys: ["3 a"],
    contacts: [],
    familyName: "Singh",
    givenName: "Maya",
    id: "known",
    numbers: [],
  };

  it("finds them by name and birth date, and asks when only the name is the same", async () => {
    const read = await readList(UNITED_STATES);

    const same = understand({ code: "US-OR", existing: { staff: [], students: [known] }, read });

    expect(same.students[0]).toMatchObject({ birthDate: "2018-04-09", id: "known" });

    const unsure = understand({
      code: "US-OR",
      existing: { staff: [], students: [{ ...known, birthDate: null }] },
      read,
    });

    expect(unsure.students.map(({ id }) => id)).not.toContain("known");
    expect(unsure.doubts.samePerson.some(({ people }) => people.includes("known"))).toBe(true);
  });

  it("never takes a different number or birth date for the same child", () => {
    const here = { ...known, classKeys: ["6 a"], familyName: null, givenName: "Ana" };

    const read = readListText(
      "Name,ID,Class,DOB\nAna Green,99999,6A,11/30/2015\nEve Fox,1,6A,1/2/2015",
    );

    const look = (facts: Partial<Comparable>) => {
      const existing = { staff: [], students: [{ ...here, ...facts }] };
      const { doubts, students } = understand({ code: "US", existing, read });
      return [students.some(({ id }) => id === "known"), doubts.samePerson.length];
    };

    // Her own birth date, then her own number, say she's somebody else.
    expect(look({ birthDate: "2014-04-09" })).toStrictEqual([false, 0]);

    expect(look({ birthDate: null, numbers: [{ label: "ID", value: "11111" }] })).toStrictEqual([
      false,
      0,
    ]);

    expect(look({ birthDate: null, numbers: [{ label: "ID", value: "999-99" }] })).toStrictEqual([
      true,
      0,
    ]);

    // One of the two dates is a mistake, and only a person knows whether it is.
    expect(
      look({ birthDate: "2014-04-09", numbers: [{ label: "ID", value: "99999" }] }),
    ).toStrictEqual([false, 1]);
  });

  it("completes a first name only where it's alone on both sides, and asks about the others", () => {
    const bare = { ...known, birthDate: null, classKeys: ["6 a"], familyName: null };

    const look = (names: string[], list: string) => {
      const students = names.map((givenName) => ({ ...bare, givenName, id: givenName }));

      const { doubts, students: found } = understand({
        code: "US",
        existing: { staff: [], students },
        read: readListText(`Name,Class\nEve Fox,6A\n${list}`),
      });

      return [
        found.filter(({ id }) => names.includes(id)).map(({ id }) => id),
        doubts.samePerson.map(({ people }) => people),
      ];
    };

    expect(look(["Ana"], "Ana Green,6A\nAna Moss,6B")).toStrictEqual([["Ana"], []]);

    expect(look(["Ana"], "Ana Green,6A\nAna Moss,6A")).toStrictEqual([
      [],
      [
        ["Ana", "0.3"],
        ["Ana", "0.4"],
      ],
    ]);

    expect(look(["Ana", "Ana 2"], "Ana Green,6A")).toStrictEqual([
      [],
      [
        ["Ana", "0.3"],
        ["Ana 2", "0.3"],
      ],
    ]);

    // Somebody wrote a parent beside her, so she isn't only a name.
    const { doubts, students } = understand({
      code: "US",
      existing: { staff: [], students: [{ ...bare, givenName: "Ana", hasFamily: true }] },
      read: readListText("Name,Class\nEve Fox,6A\nAna Green,6A"),
    });

    expect(students.map(({ id }) => id)).not.toContain("known");
    expect(doubts.samePerson).toHaveLength(1);
  });

  it("gives one line to one child, whatever else is answered", () => {
    const bare = {
      ...known,
      birthDate: null,
      classKeys: ["6 a"],
      familyName: null,
      givenName: "Ana",
    };

    const list = understand({
      answers: { samePerson: { "0.3|known": true, "0.4|known": true } },
      code: "US",
      existing: { staff: [], students: [bare] },
      read: readListText(
        "Name,Class,DOB\nEve Fox,6A,1/2/2015\nAna Green,6A,1/3/2015\nAna Moss,6A,1/4/2015",
      ),
    });

    expect(list.students.map((student) => [student.id, toFullName(student)])).toStrictEqual([
      ["0.2", "Eve Fox"],
      ["known", "Ana Green"],
      ["0.4", "Ana Moss"],
    ]);

    expect(list.doubts.samePerson).toStrictEqual([]);
  });

  it("never joins by itself what somebody said is two children", () => {
    const bare = {
      ...known,
      birthDate: null,
      classKeys: ["6 a"],
      familyName: null,
      givenName: "Ana",
    };

    // Two lines of one Ana Green, and she isn't the Ana who's here.
    const list = understand({
      answers: { samePerson: { "0.3|0.4": true, "0.4|known": false } },
      code: "US",
      existing: { staff: [], students: [bare] },
      read: readListText("Name,Class\nEve Fox,6A\nAna Green,6A\nAna Green,6A"),
    });

    expect(list.students.map(({ id }) => id)).toStrictEqual(["0.2", "0.3"]);
  });

  it("asks whose line it is when it looks like two different children", () => {
    const list = understand({
      code: "US",
      read: readListText(
        "Name,Class,DOB,Email\nAva Brooks,3A,1/2/2015,home@example.com\nAva Brooks,3A,,home@example.com\nAva Brooks,3A,1/3/2015,home@example.com",
      ),
    });

    expect(list.students).toHaveLength(3);

    expect(list.doubts.samePerson.map(({ people }) => people)).toStrictEqual([
      ["0.2", "0.3"],
      ["0.3", "0.4"],
    ]);
  });

  it("never joins two people on a name alone", () => {
    const list = understand({
      code: "US",
      read: readListText("Name,Class\nAva Brooks,3A\nAva Brooks,8B\nBen Ito,3A\nBen Ito,3A"),
    });

    expect(list.students).toHaveLength(4);
    expect(list.doubts.samePerson).toStrictEqual([{ id: "0.4|0.5", people: ["0.4", "0.5"] }]);
  });

  it("asks once about a teacher written for each class", () => {
    const list = understand({
      code: "US",
      read: readListText(
        "Teacher,Subject,Class\nGrace Lin,Math,6A\nGrace Lin,Math,6B\nGrace Lin,Math,7A",
      ),
    });

    expect(list.doubts.samePerson).toStrictEqual([
      { id: "0.2|0.3|0.4", people: ["0.2", "0.3", "0.4"] },
    ]);
  });
});

describe("a list someone pastes", () => {
  it.each([
    ["Ana\nBruno\nCarla"],
    ["Ana, Bruno, Carla"],
    ["1. Ana\n2. Bruno\n3. Carla"],
    ["Students\nAna\nBruno\nCarla"],
    ["1\tAna\n2\tBruno\n3\tCarla"],
  ])("reads first names from %j", (text) => {
    const list = understand({ code: "BR", read: readListText(text) });

    expect(list.students.map((student) => toFullName(student))).toStrictEqual([
      "Ana",
      "Bruno",
      "Carla",
    ]);
  });

  it("keeps the comma inside a name, and reads columns nobody named", () => {
    const names = understand({ code: "US", read: readListText("LIMA, Ana\nREED, Paul") });

    expect(names.students.map((student) => toFullName(student))).toStrictEqual([
      "Ana Lima",
      "Paul Reed",
    ]);

    const columns = understand({
      code: "US",
      read: readListText("Ana Lima\t6A\t3/9/2015\nPaul Reed\t6B\t12/25/2015"),
    });

    expect(showStudents(columns)).toStrictEqual([
      ["Ana Lima", "2015-03-09", "6 a", []],
      ["Paul Reed", "2015-12-25", "6 b", []],
    ]);
  });
});

describe("files that aren't a list we can read", () => {
  it.each([
    ["a photo", Buffer.from("ffd8ffe000104a464946", "hex"), "photo"],
    ["an old Excel file", Buffer.from("d0cf11e0a1b11ae1", "hex"), "closed"],
    ["nothing", Buffer.from(" \n "), "empty"],
    ["something else", Buffer.from("00010203", "hex"), "unknown"],
  ])("says so for %s", async (_, bytes, status) => {
    await expect(readList({ bytes, type: "" })).resolves.toStrictEqual({ status });
  });
});

describe("a big school", () => {
  it("reads 2,000 students in a few seconds", async () => {
    const [given, family] = ["Ana Bruno Carla Davi Elisa", "Alves Braga Costa Dias Esteves"].map(
      (names) => names.split(" "),
    );

    const bytes = writeWorkbook([
      {
        name: "Alunos",
        rows: [
          ["Nome", "Turma", "Nascimento", "Matrícula", "Nome da mãe", "Telefone da mãe"],
          ...Array.from({ length: 2000 }, (_, index) => [
            `${given?.[index % 5]} ${family?.[Math.floor(index / 5) % 5]} ${family?.[Math.floor(index / 25) % 5]}`,
            `${(index % 9) + 1}º ${"ABCDEFGH"[Math.floor(index / 9) % 8]}`,
            `${String((index % 28) + 1).padStart(2, "0")}/0${(index % 9) + 1}/201${index % 8}`,
            `M${index}`,
            `Mãe ${given?.[index % 5]} ${family?.[index % 4]}`,
            `71 9${String(80_000_000 + Math.floor(index / 2))}`,
          ]),
        ],
      },
    ]);

    const started = performance.now();
    const list = understand({ code: "BR", read: await readList({ bytes, type: "" }) });

    expect(list.students).toHaveLength(2000);
    expect(list.classes).toHaveLength(72);
    expect(performance.now() - started).toBeLessThan(10_000);
  });
});

describe("a file made to do harm", () => {
  it("stops at a few merged cells that claim a million rows", async () => {
    const bytes = writeWorkbook([
      {
        merged: ["A1:C1048576"],
        name: "Alunos",
        rows: [
          ["Nome", "Turma", "Mãe"],
          ["Ana", "6A"],
        ],
      },
    ]);

    await expect(readList({ bytes, type: "" })).resolves.toStrictEqual({ status: "big" });
  });

  it("counts every sheet's merged cells together", async () => {
    const bytes = writeWorkbook(
      Array.from({ length: 40 }, (_, index) => ({
        merged: ["A1:A900"],
        name: `Turma ${index}`,
        rows: [["Nome"], ["Ana"]],
      })),
    );

    await expect(readList({ bytes, type: "" })).resolves.toStrictEqual({ status: "big" });
  });

  it("never makes an address out of part of a longer one", () => {
    const long = `${"x".repeat(292)} ana@example.com.br`;
    const read = readListText(`Nome,Email\nAna,${long}\nBia,${"y".repeat(70)}@example.com`);
    const list = understand({ code: "BR", read });

    expect(list.students.flatMap(({ contacts }) => contacts)).toStrictEqual([]);
  });

  it.each([
    ["a heading without end", `${"名前x".repeat(50_000)},Turma\nAna,6A`],
    ["a class without end", `Nome,Turma\nAna,${"6 ".repeat(100_000)}!`],
    ["an address without end", `Nome,Email\nAna,${"a@".repeat(100_000)}`],
    [
      "one name and one day for everyone",
      `Nome,Nascimento\n${"Ana Lima,01/01/2015\n".repeat(9000)}`,
    ],
  ])("reads %s in seconds", (_, text) => {
    const started = performance.now();
    understand({ code: "BR", read: readListText(text) });

    expect(performance.now() - started).toBeLessThan(5000);
  });
});
