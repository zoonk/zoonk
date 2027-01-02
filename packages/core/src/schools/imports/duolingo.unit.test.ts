import { describe, expect, it } from "vitest";
import { findPlace } from "../places/find-place";
import { readDuolingo } from "./duolingo";
import { type ListAnswers, NO_ANSWERS } from "./list-contract";
import { type ExistingPeople } from "./settle-people";
import { understandDuolingo } from "./understand-duolingo";

const HEADINGS =
  "Full name,Username,Email,Classroom,Language,Total XP,Time Spent Learning,Other,Lessons";

const NAMES = ["Maya Singh", "Leo Park", "Ana Lopez", "Ben Ito"];

type Line = { account?: string; language?: string; name: string; room: string };

function toSheet(lines: readonly Line[], headings = HEADINGS) {
  const fields = headings.split(",");

  return {
    name: null,
    rows: [
      fields,
      ...lines.map(({ account, language = "Spanish", name, room }) => {
        const cells: Record<string, string> = {
          Classroom: room,
          "Full name": name,
          Language: language,
          Username: account ?? `discarded ${name} ${room}`,
        };

        return fields.map((field) => cells[field] ?? "discarded");
      }),
    ],
  };
}

const fillRoom = (room: string, language?: string) =>
  NAMES.map((name) => ({ language, name, room }));

function understand(
  lines: readonly Line[],
  {
    answers = NO_ANSWERS,
    code = "US",
    existing,
  }: { answers?: ListAnswers; code?: string; existing?: ExistingPeople } = {},
) {
  const rows = readDuolingo([toSheet(lines)]) ?? [];

  const { groups, list } = understandDuolingo({
    answers,
    existing,
    place: findPlace({ code }),
    rows,
  });

  return {
    classes: list.classes.map(({ gradeKeys, key, name }, index) => ({
      grades: gradeKeys,
      language: groups[index]?.targetLanguage,
      name,
      students: list.students.filter(({ classKeys }) => classKeys.includes(key)).length,
    })),
    list,
  };
}

describe("Duolingo's own reports", () => {
  it.each([
    [HEADINGS],
    ["Lessons,Practice,Level Review,Other,Time Spent Learning,Language,Classroom,Full name"],
    ["Classroom,Full name,Username,Other,Match Madness,Writing,Stories,Language"],
  ])("keep only names, classes and languages from %s", (headings) => {
    const rows = readDuolingo([toSheet(fillRoom("Spanish 1"), headings)]);

    expect(rows?.map(({ name }) => name)).toStrictEqual(NAMES);
    expect(JSON.stringify(rows)).not.toContain("discarded");
  });

  it("are no other list", () => {
    expect(readDuolingo([toSheet([], "Full name,Classroom,Language")])).toBeNull();
  });

  it.each([
    "3rd Period Spanish",
    "4th Block Spanish II",
    "1st Hour Spanish 2",
    "ESL 3",
    "SPANISH 2",
    "Spanish 1 AM",
    "Group A",
    "Class 7B Spanish",
    "Room 12",
    "Class of 2027",
    "7A",
  ])("bring %s whole, as it's written, and ask its grade", (room) => {
    const { classes, list } = understand(fillRoom(room));

    expect(classes).toStrictEqual([{ grades: [], language: "es", name: room, students: 4 }]);
    expect(list.doubts.classes).toStrictEqual([{ key: room, name: room, students: 4 }]);
  });

  it.each([
    ["7th Grade Spanish", "US", ["7"]],
    ["Grades 7-8 Spanish", "US", ["7", "8"]],
    ["4th Grade Spanish", "US", ["4"]],
    ["7º ano A Inglês", "BR", ["7"]],
  ])("read the grade %s says in words", (room, code, grades) => {
    expect(understand(fillRoom(room), { code }).classes[0]?.grades).toStrictEqual(grades);
  });

  it("keep two classes apart that differ only by when they meet", () => {
    const { classes } = understand([...fillRoom("Spanish 1 AM"), ...fillRoom("Spanish 1 PM")]);

    expect(classes.map(({ name, students }) => [name, students])).toStrictEqual([
      ["Spanish 1 AM", 4],
      ["Spanish 1 PM", 4],
    ]);
  });

  it("ask about every name that isn't one, and take the teacher's word for it", () => {
    const lines = [
      ...fillRoom("Spanish 1"),
      ...["Sofia07", "", "kid@example.com", "Spanish 1", "12345"].map((name) => ({
        name,
        room: "Spanish 1",
      })),
    ];

    const { list } = understand(lines);
    const [made, empty, ...others] = list.doubts.rows;

    expect(made).toMatchObject({ name: "Sofia07", row: 6, sheet: "Spanish 1" });
    expect(list.doubts.rows).toHaveLength(5);

    const rows = {
      [made?.id ?? ""]: { name: "Sofia07" },
      [empty?.id ?? ""]: { name: "Tia Moon" },
      ...Object.fromEntries(others.map(({ id }) => [id, { skip: true }])),
    };

    const answered = understand(lines, { answers: { ...NO_ANSWERS, rows } });

    expect(answered.list.doubts.rows).toStrictEqual([]);
    expect(answered.classes[0]?.students).toBe(6);
  });

  it("make a small class of the few who learn another language, with one answer for both grades", () => {
    const { classes } = understand(
      [
        ...fillRoom("World 1"),
        { language: "French", name: "Tia Moon", room: "World 1" },
        { language: "", name: "Oz Lim", room: "World 1" },
      ],
      { answers: { ...NO_ANSWERS, classes: { "World 1": ["8"] } } },
    );

    expect(classes).toStrictEqual([
      { grades: ["8"], language: "es", name: "World 1", students: 5 },
      { grades: ["8"], language: "fr", name: "World 1 · French", students: 1 },
    ]);
  });

  it("say a language we don't teach is for the teacher to pick", () => {
    expect(understand(fillRoom("Latin 1", "Latin")).classes[0]?.language).toBeNull();
  });

  it("know one account in two classes is one student", () => {
    const { list } = understand([
      { account: "jo", name: "Jo Lin", room: "Spanish 1" },
      { account: "jo", language: "French", name: "Jo Lin", room: "French 1" },
    ]);

    expect(list.students.map(({ classKeys }) => classKeys)).toStrictEqual([
      ["Spanish 1", "French 1"],
    ]);
  });

  it("find who's there already, in this class or beside it, and ask nothing", () => {
    const person = { birthDate: null, contacts: [], numbers: [] };

    const existing: ExistingPeople = {
      classes: [
        { gradeKeys: ["7"], key: "Spanish 1" },
        { gradeKeys: ["7"], key: "7B" },
      ],
      staff: [],
      students: [
        {
          ...person,
          classKeys: ["Spanish 1"],
          familyName: "Singh",
          givenName: "Maya",
          grades: { "Spanish 1": "7" },
          id: "maya",
        },
        {
          ...person,
          classKeys: ["7B"],
          familyName: "Park",
          givenName: "Leo",
          grades: { "7B": "7" },
          id: "leo",
        },
      ],
    };

    const { list } = understand(fillRoom("Spanish 1"), { existing });

    expect(list.doubts.samePerson).toStrictEqual([]);
    expect(list.doubts.classes).toStrictEqual([]);

    expect(list.students.map(({ id }) => id)).toStrictEqual([
      "maya",
      "leo",
      "duolingo.2",
      "duolingo.3",
    ]);
  });
});
