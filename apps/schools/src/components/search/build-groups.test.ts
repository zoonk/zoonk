import { type FoundPerson } from "@zoonk/core/schools/ask/find-people";
import { type SearchClass } from "@zoonk/core/schools/ask/open-search";
import { PrinterIcon } from "lucide-react";
import { describe, expect, it } from "vitest";
import { type SearchRow, buildGroups } from "./build-groups";
import { readPlanSaid } from "./read-plan-said";
import { type ClassTask } from "./use-class-tasks";

const MARKS = { attendance: "change", marks: "change" } as const;

const SIX: SearchClass = {
  areas: MARKS,
  hasAll: true,
  id: "six",
  name: "6A",
  subjects: [{ id: "six-math", name: "Mathematics" }],
};

/** Somebody else's class, where this person only takes attendance. */
const SEVEN: SearchClass = {
  ...SIX,
  areas: { attendance: "change" },
  hasAll: false,
  id: "seven",
  name: "7B",
  subjects: [],
};

const EIGHT: SearchClass = { ...SIX, id: "eight", name: "8C" };

const TASKS: ClassTask[] = [
  {
    canIn: ({ areas }) => areas.attendance !== undefined,
    fills: ["day"],
    icon: PrinterIcon,
    id: "attendance",
    label: "Attendance",
    toPath: ({ id }, { day }) => `/${id}/attendance${day ? `?day=${day}` : ""}`,
    words: "attendance, absent",
  },
  {
    canIn: ({ areas }) => areas.marks !== undefined,
    fills: ["personId", "subjectId"],
    icon: PrinterIcon,
    id: "grades",
    label: "Grades",
    toPath: ({ id }, { personId, subjectId }) => `/${id}/grades/${subjectId}/${personId}`,
    words: "grades, average",
  },
];

const PAGE = {
  href: "/settings",
  icon: PrinterIcon,
  id: "settings",
  isPlace: true,
  label: "Settings",
  words: "settings, options",
};

function person(id: string, facts: Partial<FoundPerson>): FoundPerson {
  return {
    children: [],
    classes: [{ id: "six", name: "6A" }],
    family: null,
    hasLeft: false,
    id,
    isStudent: true,
    name: id,
    named: [],
    roles: [],
    ...facts,
  };
}

function build(text: string, { classes = [SIX, SEVEN, EIGHT], people = [] as FoundPerson[] } = {}) {
  return buildGroups({
    classTasks: TASKS,
    classes,
    items: [],
    locale: "en",
    pageTasks: [PAGE],
    people,
    plan: null,
    text,
    today: "2026-12-24",
  });
}

const say = (row: SearchRow) => (row.kind === "pick" ? `${row.id}?` : row.href);

const shown = (...given: Parameters<typeof build>) =>
  build(...given).map(({ id, rows }) => [id, ...rows.map((row) => say(row))]);

describe("what the box makes of some words", () => {
  it("shows the menu's places before anybody types", () => {
    expect(shown("")).toStrictEqual([["pages", "/settings"]]);
  });

  it("puts a person first when all of it is a name", () => {
    expect(shown("ava", { people: [person("ava", {})] })[0]).toStrictEqual([
      "people",
      "/people/ava",
    ]);
  });

  it("fills in the class, the subject and the day a sentence says", () => {
    expect(shown("math grades of 6A")[0]).toStrictEqual([
      "pages",
      "/six/grades/six-math/undefined",
    ]);

    expect(shown("who was absent in 7B yesterday")[0]).toStrictEqual([
      "pages",
      "/seven/attendance?day=2026-12-23",
    ]);
  });

  it("goes to where a named student is, with them", () => {
    const people = [person("ava", { named: ["ava"] })];

    expect(shown("grades of ava", { people })[0]).toStrictEqual([
      "pages",
      "/six/grades/undefined/ava",
    ]);
  });

  it("offers each when two students have the name", () => {
    const people = [
      person("one", { named: ["ava"] }),
      person("two", { classes: [{ id: "eight", name: "8C" }], named: ["ava"] }),
    ];

    expect(shown("grades of ava", { people })[0]).toStrictEqual([
      "pages",
      "/six/grades/undefined/one",
      "/eight/grades/undefined/two",
    ]);
  });

  it("asks which class when nobody said, and doesn't when there's one", () => {
    expect(shown("grades")).toStrictEqual([["pages", "grades?"]]);

    expect(shown("grades", { classes: [SIX, SEVEN] })).toStrictEqual([
      ["pages", "/six/grades/undefined/undefined"],
    ]);
  });

  it("never offers what this person can't do in the class they said", () => {
    const pages = build("grades of 7B", { classes: [SIX, SEVEN] }).find(({ id }) => id === "pages");

    expect(pages).toBeUndefined();
  });

  it("offers a class's own things when only the class was said", () => {
    expect(shown("6A")).toStrictEqual([
      ["classes", "/classes/six"],
      ["pages", "/six/attendance", "/six/grades/undefined/undefined"],
    ]);
  });

  describe("a class planned in a sentence", () => {
    const PLAN: ClassTask = {
      canIn: ({ areas }) => areas.teaching === "change",
      icon: PrinterIcon,
      id: "plan",
      label: "Plan",
      toPath: ({ id }) => `/${id}/plan`,
      words: "lesson plan, plan class, next class",
    };

    const FRACTIONS = {
      classes: [
        { classId: "six", className: "6A", gradeKey: null, subjectId: "six-math" },
        { classId: "eight", className: "8C", gradeKey: "8", subjectId: "eight-math" },
      ],
      code: null,
      credit: null,
      gradeKey: null,
      id: "fractions",
      isWritten: true,
      picture: null,
      title: "Compare fractions",
    };

    /** The library's answer to whatever is left once the class, the day and the small words are out. */
    function plan(text: string) {
      const known = {
        classTasks: [...TASKS, PLAN],
        classes: [SIX, SEVEN, EIGHT],
        locale: "en",
        text,
        // A Thursday.
        today: "2026-12-24",
      };

      const said = readPlanSaid({ ...known, smallWords: "a, the, for, on, about, lesson" });
      const items = said?.topic === "fractions" ? [FRACTIONS] : [];
      const groups = buildGroups({ ...known, items, pageTasks: [PAGE], people: [], plan: said });
      return groups[0]?.id === "items" ? groups[0].rows.map((row) => say(row)) : [];
    }

    it("opens the draft of that class on that day, which is still ahead", () => {
      expect(plan("plan a lesson about fractions for 6A on Tuesday")).toStrictEqual([
        "/library/fractions/plan?class=six-math&day=2026-12-29",
      ]);
    });

    it("offers each class that could have it when none is said", () => {
      expect(plan("plan fractions")).toStrictEqual([
        "/library/fractions/plan?class=six-math",
        "/library/fractions/plan?class=eight-math&grade=8",
      ]);
    });

    it("plans nothing for a class that doesn't follow it", () => {
      expect(plan("plan fractions for 7B")).toStrictEqual([]);
    });

    it("plans nothing when the sentence is about something else", () => {
      expect(plan("attendance 6A fractions")).toStrictEqual([]);
    });
  });
});
