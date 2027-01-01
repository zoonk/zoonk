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
  Pick<Parameters<typeof understandList>[0], "chosen" | "existing">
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
  it("reads where a child lives, and never where a parent or the staff do", () => {
    const { leftOut, students } = understand({
      chosen: { "Onde mora": { nth: 1, of: "person", what: "address" } },
      code: "BR",
      read: readListText(
        "Nome,Turma,Onde mora,Endereço da mãe\nAna Lima,6A,Rua das Flores 12,Rua do Sol 9",
      ),
    });

    expect(students).toMatchObject([{ homeAddress: "Rua das Flores 12", rollNumber: null }]);
    expect(leftOut).toStrictEqual(["Endereço da mãe"]);

    const staff = understand({
      code: "BR",
      read: readListText("Nome,Cargo,Endereço\nRita Nunes,Secretária,Rua do Sol 9"),
    });

    expect(staff.leftOut).toStrictEqual(["Endereço"]);
  });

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

describe("a gradebook's file, which is mostly columns of work", () => {
  const work = Array.from({ length: 12 }, (_, index) => `Ratios ${index + 1}`);
  const each = (value: string) => work.map(() => value);

  it("reads who's in a class of Google Classroom, under its lines of dates and points", () => {
    const { students } = understand({
      code: "US-OR",
      read: readListText(
        [
          ["Last Name", "First Name", "Email Address", ...work],
          ["Date", "", "", ...each("2026-10-02")],
          ["Points", "", "", ...each("100")],
          ["Moss", "Ava", "ava@school.example", ...each("90")],
          ["Date", "Masami", "masami@school.example", ...each("80")],
        ]
          .map((row) => row.join(","))
          .join("\n"),
      ),
    });

    expect(students.map((student) => toFullName(student))).toStrictEqual([
      "Ava Moss",
      "Masami Date",
    ]);
  });

  it("reads the class too where the file says it, as Canvas does", () => {
    const read = understand({
      code: "US-OR",
      read: readListText(
        [
          ["Student", "ID", "SIS Login ID", "Section", ...work],
          ["    Points Possible", "", "", "", ...each("10")],
          ['"Moss, Ava"', "101", "ava", "Math 6A", ...each("9")],
        ]
          .map((row) => row.join(","))
          .join("\n"),
      ),
    });

    expect(showStudents(read)).toStrictEqual([["Ava Moss", null, "math 6a", []]]);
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
      answers: { classes: { girassol: ["pequenas"] }, rows: { "1.6": { name: "Luís Carvalho" } } },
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

/** What a list says of its classes and grades, and what it leaves to be asked. */
function readGrades(text: string, options: Partial<Parameters<typeof understand>[0]> = {}) {
  const { classes, doubts, students } = understand({
    code: "US",
    read: readListText(text),
    ...options,
  });

  return {
    asked: doubts.grades.map(({ gradeKeys, students: left }) => [
      gradeKeys.join("+"),
      left.map(({ row }) => row).join(" "),
    ]),
    classes: classes.map(({ gradeKeys, name }) => [name, gradeKeys.join("+")]),
    grades: students.map(({ classKeys: [key = ""], givenName, grades }) => [
      givenName,
      grades[key] ?? null,
    ]),
    pair: doubts.pair?.name ?? null,
  };
}

describe("a class of several grades", () => {
  it("takes each child's grade from the list's own column", () => {
    expect(readGrades("Name,Class,Grade\nAva Moss,Oak,5\nBen Ito,Oak,6")).toStrictEqual({
      asked: [],
      classes: [["Oak", "5+6"]],
      grades: [
        ["Ava", "5"],
        ["Ben", "6"],
      ],
      pair: null,
    });

    expect(readGrades("Name,Class,Grade\nAva Moss,5/6 Oak,5\nBen Ito,5/6 Oak,6")).toMatchObject({
      classes: [["5/6 Oak", "5+6"]],
      grades: [
        ["Ava", "5"],
        ["Ben", "6"],
      ],
    });
  });

  it("asks about whoever it doesn't say, and never gives them the first", () => {
    const list = "Name,Class,Grade\nAva Moss,5/6 Oak,\nBen Ito,5/6 Oak,6\nCal Reid,5/6 Oak,";

    expect(readGrades(list)).toMatchObject({
      asked: [["5+6", "0.2 0.4"]],
      grades: [
        ["Ava", null],
        ["Ben", "6"],
        ["Cal", null],
      ],
    });

    const rows = { "0.2": { gradeKey: "5" }, "0.4": { gradeKey: "8" } };

    // Grade 8 isn't one of the class's, whoever sends it.
    expect(readGrades(list, { answers: { rows } })).toMatchObject({
      asked: [["5+6", "0.4"]],
      grades: [
        ["Ava", "5"],
        ["Ben", "6"],
        ["Cal", null],
      ],
    });
  });

  it("asks when the school's own class of that name has several", () => {
    const existing = { classes: [{ gradeKeys: ["5", "6"], key: "oak" }], staff: [], students: [] };

    expect(readGrades("Name,Class\nAva Moss,Oak\nBen Ito,Oak", { existing })).toMatchObject({
      asked: [["5+6", "0.2 0.3"]],
      classes: [["Oak", "5+6"]],
    });
  });

  it("asks once what 6/7 is, and reads every class by the answer", () => {
    const list = "Name,Class\nAva Moss,6/7\nBen Ito,3/4";

    expect(readGrades(list).pair).toBe("6/7");

    expect(readGrades(list, { answers: { pairs: "section" } })).toStrictEqual({
      asked: [],
      classes: [
        ["6/7", "6"],
        ["3/4", "3"],
      ],
      grades: [
        ["Ava", "6"],
        ["Ben", "3"],
      ],
      pair: null,
    });

    expect(readGrades(list, { answers: { pairs: "grades" } })).toMatchObject({
      asked: [
        ["6+7", "0.2"],
        ["3+4", "0.3"],
      ],
      classes: [
        ["6/7", "6+7"],
        ["3/4", "3+4"],
      ],
      pair: null,
    });
  });

  it("asks nothing about 6/7 when the list itself tells", () => {
    // No school has grades 6 and 1 together, and it names all its classes the same way.
    expect(readGrades("Name,Class\nAva Moss,6/7\nBen Ito,6/1")).toMatchObject({
      classes: [
        ["6/7", "6"],
        ["6/1", "6"],
      ],
      pair: null,
    });

    expect(readGrades("Name,Class,Grade\nAva Moss,6/7,6\nBen Ito,6/7,7")).toMatchObject({
      classes: [["6/7", "6+7"]],
      grades: [
        ["Ava", "6"],
        ["Ben", "7"],
      ],
      pair: null,
    });
  });
});

function readNames(text: string, options: Partial<Parameters<typeof understand>[0]> = {}) {
  const { classes, doubts } = understand({ code: "US", read: readListText(text), ...options });

  return {
    asked: doubts.sharedName?.name ?? null,
    classes: classes.map(({ gradeKeys, name }) => [name, gradeKeys.join("+")]),
  };
}

/** Red in grades 1 and 2, with whoever teaches each. */
const withTeachers = (first: string, second: string) =>
  `Name,Class,Grade,Teacher\nAva Moss,Red,1,${first}\nBen Ito,Red,2,${second}\nCal Reid,Red,2,${second}`;

describe("one name beside several grades", () => {
  const RED = "Name,Class,Grade\nAva Moss,Red,1\nBen Ito,Red,2\nCal Reid,Red,2";

  const EACH = [
    ["1 Red", "1"],
    ["2 Red", "2"],
  ];

  it("asks once if it's one class, and reads every name by the answer", () => {
    const list = `${RED}\nDee Park,Blue,1\nEli Fox,Blue,2`;

    expect(readNames(list).asked).toBe("Red");

    expect(readNames(list, { answers: { names: "byGrade" } })).toStrictEqual({
      asked: null,
      classes: [...EACH, ["1 Blue", "1"], ["2 Blue", "2"]],
    });

    expect(readNames(list, { answers: { names: "together" } })).toStrictEqual({
      asked: null,
      classes: [
        ["Red", "1+2"],
        ["Blue", "1+2"],
      ],
    });
  });

  it("asks nothing when its teachers, its numbers or the school's own classes tell", () => {
    expect(readNames(withTeachers("Grace Lin", "Theo Park"))).toStrictEqual({
      asked: null,
      classes: EACH,
    });

    expect(readNames(withTeachers("Grace Lin", "Grace Lin"))).toStrictEqual({
      asked: null,
      classes: [["Red", "1+2"]],
    });

    expect(
      readNames("Name,Class,Grade,Roll\nAva Moss,Red,1,1\nBen Ito,Red,2,1\nCal Reid,Red,2,2"),
    ).toStrictEqual({ asked: null, classes: EACH });

    const existing = { classes: [{ gradeKeys: ["1"], key: "1 red" }], staff: [], students: [] };

    expect(readNames(RED, { existing })).toStrictEqual({ asked: null, classes: EACH });
  });

  it("asks nothing of a name in one grade, or of a letter", () => {
    expect(readNames("Name,Class,Grade\nAva Moss,Red,1\nBen Ito,A,1\nCal Reid,A,2")).toStrictEqual({
      asked: null,
      classes: [
        ["Red", "1"],
        ["1A", "1"],
        ["2A", "2"],
      ],
    });
  });

  it("asks the grade of a child whose line leaves it out", () => {
    const list = `${RED}\nDee Park,Red,`;
    const names = "byGrade" as const;

    const { doubts } = understand({ answers: { names }, code: "US", read: readListText(list) });

    expect(doubts.classes).toStrictEqual([{ key: "red", name: "Red", students: 1 }]);

    expect(readNames(list, { answers: { classes: { red: ["2"] }, names } })).toStrictEqual({
      asked: null,
      classes: EACH,
    });
  });
});

describe("a list someone pastes", () => {
  it("never loses somebody whose name is also a word over a column, or a total's", () => {
    const names = ["Al", "Anne", "Ed", "Mae", "Nina", "Sumaya"];
    const withClass = names.map((name) => `${name} Kind,6A`);
    const numbered = names.map((name, index) => `${index + 1}. ${name}`);

    for (const lines of [names, numbered, ["Name,Class", ...withClass, "Total,6"]]) {
      const { students } = understand({ code: "US-OR", read: readListText(lines.join("\n")) });

      expect(students.map(({ givenName }) => givenName)).toStrictEqual(names);
    }
  });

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

function showEmails({ adults, doubts, students }: Understood) {
  return {
    adults: adults.map(({ contacts }) => contacts.map(({ address }) => address)),
    asks: doubts.emails,
    home: students.map(({ contacts }) => contacts.map(({ address }) => address)),
    own: students.map(({ emails }) => emails),
  };
}

const readEmailsIn = (text: string, more: Partial<Parameters<typeof understand>[0]> = {}) =>
  showEmails(understand({ code: "BR", read: readListText(text), ...more }));

describe("emails in a list of students", () => {
  it("are theirs when the heading says so, and never their mother's", () => {
    expect(
      readEmailsIn(
        "Nome,Turma,E-mail do aluno,Nome da mãe,E-mail da mãe\nAna Lima,9A,ana@uni.example,Rosa Lima,rosa@mail.example",
      ),
    ).toStrictEqual({
      adults: [["rosa@mail.example"]],
      asks: null,
      home: [[]],
      own: [["ana@uni.example"]],
    });

    expect(
      readEmailsIn("Nome,Turma,E-mail institucional\nAna Lima,9A,ana@uni.example").own,
    ).toStrictEqual([["ana@uni.example"]]);
  });

  it("are asked about once when it only says Email, and are the family's until somebody answers", () => {
    const list = "Nome,Turma,Email\nAna Lima,9A,Ana@Uni.example\nBia Reis,9A,bia@uni.example";
    const homes = [["ana@uni.example"], ["bia@uni.example"]];

    expect(readEmailsIn(list)).toMatchObject({
      asks: "ana@uni.example",
      home: homes,
      own: [[], []],
    });

    expect(readEmailsIn(list, { answers: { emails: "family" } })).toMatchObject({
      asks: null,
      home: homes,
      own: [[], []],
    });

    expect(readEmailsIn(list, { answers: { emails: "students" } })).toMatchObject({
      asks: null,
      home: [[], []],
      own: homes,
    });

    // Nobody asks about a first grade.
    expect(readEmailsIn("Nome,Turma,Email\nAna Lima,1A,rosa@mail.example")).toMatchObject({
      asks: null,
      home: [["rosa@mail.example"]],
      own: [[]],
    });
  });

  it("are nobody's own when two students share one, or their parent has it too", () => {
    const answers = { emails: "students" } as const;

    expect(
      readEmailsIn(
        "Nome,Turma,Email\nAna Lima,9A,home@mail.example\nBia Lima,8A,home@mail.example",
        { answers },
      ),
    ).toMatchObject({ home: [["home@mail.example"], ["home@mail.example"]], own: [[], []] });

    expect(
      readEmailsIn(
        "Nome,Turma,Email do aluno,Nome da mãe,Email da mãe\nAna Lima,9A,rosa@mail.example,Rosa Lima,rosa@mail.example",
      ),
    ).toMatchObject({ adults: [["rosa@mail.example"]], home: [[]], own: [[]] });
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

  it("asks for the name of whoever has a made-up one beside their class", () => {
    const { doubts } = understand({
      code: "US-OR",
      read: readListText("Name,Class\nAva Moss,6A\nBen Ito,6A\nSofia2007,6B\nPage 1 of 3,"),
    });

    expect(doubts.rows.map(({ name, problem }) => [name, problem])).toStrictEqual([
      ["Sofia2007", "name"],
    ]);
  });
});

describe("languages", () => {
  it("asks before using a class language for messages home, even if an automatic match said it was spoken at home", () => {
    const read = readListText("Full name,Grade,Language\nEmma James,7,Spanish");
    const chosen = { Language: { nth: 1, of: "person" as const, what: "language" as const } };
    const list = understand({ chosen, code: "US", read });

    expect(list.doubts.language).toBe(true);
    expect(list.students[0]?.languages).toStrictEqual([]);

    expect(
      understand({ answers: { language: "learning" }, code: "US", read }).students[0]?.languages,
    ).toStrictEqual([]);

    expect(
      understand({ answers: { language: "home" }, code: "US", read }).students[0]?.languages,
    ).toStrictEqual(["Spanish"]);

    const home = readListText("Full name,Grade,Home language\nEmma James,7,Spanish");

    expect(understand({ code: "US", read: home }).students[0]?.languages).toStrictEqual([
      "Spanish",
    ]);
  });
});
