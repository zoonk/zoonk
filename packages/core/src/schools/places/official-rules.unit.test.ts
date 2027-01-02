import { describe, expect, it } from "vitest";
import { limitAiHelp } from "./ai-help";
import { type AttendanceCount, countAttendance, getAttendanceShare } from "./attendance";
import { countYear } from "./calendar";
import { findDates } from "./date-rules";
import { PLACE_FILES } from "./files";
import { findPlace } from "./find-place";
import { matchTermChoice, openYear } from "./open-year";
import { type SchoolChanges } from "./place-schema";
import { ELSEWHERE, MISSED } from "./subject-mark";
import { type SubjectYear } from "./year-outcome";
import { getYearResult } from "./year-result";
import { type YearRules } from "./year-schema";

function open({ changes, code, year }: { changes?: SchoolChanges; code: string; year: number }) {
  const opened = openYear({ changes, code, year });

  if (!opened.ok) {
    throw new Error(JSON.stringify(opened));
  }

  return opened.rules;
}

const BRAZIL = open({ code: "BR", year: 2027 });
const TEXAS = open({ code: "US-TX", year: 2026 });
const ENGLAND = open({ code: "GB-ENG", year: 2026 });

function away({
  expected,
  ...marks
}: Partial<AttendanceCount> & { expected: number }): AttendanceCount {
  return { excused: 0, expected, late: 0, leftOut: 0, unexcused: 0, ...marks };
}

function subject(key: string, marks: (number | string)[], more: Partial<SubjectYear> = {}) {
  return {
    ...more,
    key,
    terms: Object.fromEntries(marks.map((mark, index) => [String(index + 1), mark])),
  };
}

type Case = {
  attendance: AttendanceCount;
  council?: boolean;
  credits?: number;
  decidedBy: string;
  grade: string;
  law: string;
  name: string;
  outcome: string;
  subjects: SubjectYear[];
};

const LESSONS = away({ expected: 1000 });
const TOP = subject("math", [10, 10, 10, 10]);
const LDB_24_VI = "LDB, art. 24, VI: 75% of the year's hours, whatever the reason for being away";
const LDB_24_V = "LDB, art. 24, V, e: a student with low marks must be offered recovery";

const BRAZILIAN_STUDENTS: Case[] = [
  {
    attendance: LESSONS,
    decidedBy: "subject",
    grade: "6",
    law: "The school's own mark, 6 here",
    name: "passes at 6,1",
    outcome: "passed",
    subjects: [subject("math", [6, 7, 6.5, 5])],
  },
  {
    attendance: LESSONS,
    decidedBy: "subject",
    grade: "6",
    law: "The school's own rounding, to the nearest tenth here",
    name: "passes when 5,95 rounds to 6,0",
    outcome: "passed",
    subjects: [subject("math", [5.9, 6, 5.9, 6])],
  },
  {
    attendance: LESSONS,
    council: true,
    decidedBy: "recovery",
    grade: "6",
    law: LDB_24_V,
    name: "goes to recovery at 5,4",
    outcome: "recovery",
    subjects: [subject("math", [4.1, 5.5, 6, 6]), subject("history", [8, 8, 8, 8])],
  },
  {
    attendance: LESSONS,
    decidedBy: "subject",
    grade: "6",
    law: LDB_24_V,
    name: "passes after recovery",
    outcome: "passed",
    subjects: [subject("math", [4.1, 5.5, 6, 6], { recovery: 6.5 })],
  },
  {
    attendance: LESSONS,
    council: true,
    decidedBy: "subject",
    grade: "EM2",
    law: LDB_24_V,
    name: "fails after a recovery nobody took, for the council to see",
    outcome: "failed",
    subjects: [subject("physics", [4, 4, 4, 4], { recovery: MISSED })],
  },
  {
    attendance: away({ expected: 1000, unexcused: 250 }),
    decidedBy: "subject",
    grade: "9",
    law: LDB_24_VI,
    name: "passes at exactly 75%",
    outcome: "passed",
    subjects: [TOP],
  },
  {
    attendance: away({ excused: 200, expected: 1000, unexcused: 51 }),
    decidedBy: "attendance",
    grade: "9",
    law: LDB_24_VI,
    name: "fails under 75% with top marks and good reasons",
    outcome: "failed",
    subjects: [TOP],
  },
  {
    attendance: away({ excused: 200, expected: 1000, leftOut: 60, unexcused: 30 }),
    decidedBy: "subject",
    grade: "9",
    law: "LDB, art. 7º-A, § 2º: a religious day made up is as good as being there",
    name: "isn't held by religious days made up",
    outcome: "passed",
    subjects: [TOP],
  },
  {
    attendance: LESSONS,
    decidedBy: "always",
    grade: "2",
    law: "Resolução CNE/CEB 7/2010, art. 30, § 1º: the first three grades are one block",
    name: "isn't held back in the first two grades",
    outcome: "passed",
    subjects: [subject("portuguese", [3, 3, 4, 4])],
  },
  {
    attendance: away({ expected: 200, unexcused: 100 }),
    decidedBy: "always",
    grade: "pequenas",
    law: "LDB, art. 31, I: no promotion in early childhood, even below the 60% of IV",
    name: "moves on from preschool",
    outcome: "passed",
    subjects: [],
  },
  {
    attendance: away({ expected: 480, unexcused: 20 }),
    decidedBy: "subject",
    grade: "6",
    law: "LDB, art. 24, V, a: results over the time they were taught here",
    name: "arrives in the middle of the year",
    outcome: "passed",
    subjects: [subject("math", [ELSEWHERE, ELSEWHERE, 6, 6.5])],
  },
];

const DAYS = away({ expected: 170 });
const TEC_25_092 = "Tex. Educ. Code 25.092: 90% of the days each class is offered";

const TEXAN_STUDENTS: Case[] = [
  {
    attendance: DAYS,
    decidedBy: "subject",
    grade: "5",
    law: "Tex. Educ. Code 28.021(a): by achievement; 70 is the district's own line",
    name: "passes at 70",
    outcome: "passed",
    subjects: [subject("math", [68, 72])],
  },
  {
    attendance: DAYS,
    decidedBy: "subject",
    grade: "5",
    law: "Tex. Educ. Code 28.021(a)",
    name: "fails at 69",
    outcome: "failed",
    subjects: [subject("math", [69, 69])],
  },
  {
    attendance: away({ expected: 170, unexcused: 17 }),
    decidedBy: "subject",
    grade: "K",
    law: TEC_25_092,
    name: "passes at exactly 90%",
    outcome: "passed",
    subjects: [subject("math", [90, 90])],
  },
  {
    attendance: away({ excused: 10, expected: 170, unexcused: 8 }),
    decidedBy: "attendance",
    grade: "K",
    law: "Tex. Educ. Code 25.092(a-1): from 75%, with a plan the principal approves",
    name: "needs a plan between 75% and 90%",
    outcome: "plan",
    subjects: [subject("math", [90, 90])],
  },
  {
    attendance: away({ expected: 170, unexcused: 43 }),
    decidedBy: "attendance",
    grade: "5",
    law: "Tex. Educ. Code 25.092(a-1), (b): under 75%, only the committee",
    name: "gets no final grade under 75%",
    outcome: "failed",
    subjects: [subject("math", [90, 90])],
  },
  {
    attendance: away({ expected: 170, leftOut: 60, unexcused: 11 }),
    decidedBy: "subject",
    grade: "5",
    law: "Tex. Educ. Code 25.092(a-3): a serious illness isn't considered",
    name: "isn't held by a serious illness",
    outcome: "passed",
    subjects: [subject("math", [90, 90])],
  },
  {
    attendance: DAYS,
    credits: 1.5,
    decidedBy: "credits",
    grade: "9",
    law: "19 TAC 74.26(c), (d): 70 earns the credit; half a course may earn half",
    name: "earns one credit and a half",
    outcome: "credits",
    subjects: [subject("math", [70, 70]), subject("science", [80, 50])],
  },
  {
    attendance: DAYS,
    credits: 0.5,
    decidedBy: "credits",
    grade: "9",
    law: TEC_25_092,
    name: "loses the credit of the one class they skipped",
    outcome: "credits",
    subjects: [
      subject("math", [95, 95], { attendance: away({ expected: 170, unexcused: 60 }) }),
      subject("health", [95, 95], { credits: 0.5 }),
    ],
  },
  {
    attendance: DAYS,
    decidedBy: "subject",
    grade: "7",
    law: "19 TAC 74.26(a)(1): the new school takes what the old one gave",
    name: "arrives in the middle with a mark from the other school",
    outcome: "passed",
    subjects: [subject("math", [75, 68])],
  },
];

const ENGLISH_STUDENTS: Case[] = [
  {
    attendance: away({ excused: 5, expected: 380 }),
    decidedBy: "always",
    grade: "5",
    law: "No rule in England holds a child back a year",
    name: "goes on when every mark is as expected",
    outcome: "passed",
    subjects: [subject("math", ["expected", "expected", "expected"])],
  },
  {
    attendance: away({ expected: 380, unexcused: 190 }),
    decidedBy: "always",
    grade: "5",
    law: "Working together to improve school attendance, paragraph 134: under 90% asks for help, not a repeat",
    name: "goes on after half a year away, still working towards it",
    outcome: "passed",
    subjects: [subject("math", ["towards", "towards", "towards"])],
  },
  {
    attendance: away({ expected: 250 }),
    decidedBy: "always",
    grade: "8",
    law: "No rule in England holds a child back a year",
    name: "arrives in the spring with nothing from the other school",
    outcome: "passed",
    subjects: [subject("math", [ELSEWHERE, "expected", "greater"])],
  },
];

function finish({ rules, student }: { rules: YearRules; student: Case }) {
  const { because, councilMayDecide, credits, outcome } = getYearResult({ ...student, rules });
  return { council: councilMayDecide, credits, decidedBy: because[0]?.rule, outcome };
}

function toExpected({ council = false, credits = 0, decidedBy, outcome }: Case) {
  return { council, credits, decidedBy, outcome };
}

describe("who passes", () => {
  it.each(BRAZILIAN_STUDENTS)("Brazil: $name ($law)", (student) => {
    expect(finish({ rules: BRAZIL, student })).toStrictEqual(toExpected(student));
  });

  it.each(TEXAN_STUDENTS)("Texas: $name ($law)", (student) => {
    expect(finish({ rules: TEXAS, student })).toStrictEqual(toExpected(student));
  });
});

/** With one failed subject allowed, on the average of the year. */
function judgeAverage(marks: number[]) {
  const rules: YearRules = {
    ...BRAZIL,
    passing: [{ by: "year", carry: 1, council: false, kind: "marks" }],
  };

  const subjects = ["math", "history", "science"].map((key, index) =>
    subject(
      key,
      Array.from({ length: 4 }, () => marks[index] ?? 0),
    ),
  );

  return getYearResult({ attendance: LESSONS, grade: "6", rules, subjects }).outcome;
}

describe("subjects a student may take along", () => {
  it("counts the subjects they failed, and not the one average that says so", () => {
    expect(judgeAverage([0, 0, 0])).toBe("failed");
    expect(judgeAverage([2, 6, 7])).toBe("passed");
  });
});

describe("England", () => {
  it.each(ENGLISH_STUDENTS)("$name ($law)", (student) => {
    expect(finish({ rules: ENGLAND, student })).toStrictEqual(toExpected(student));
  });

  it("counts a day of illness, and never one the school was closed or a morning at another school", () => {
    const count = countAttendance({
      codes: ["I", "O", "L", "V", "Y4", "D"],
      rules: ENGLAND,
      taken: 10,
    });

    expect(count).toStrictEqual({ excused: 1, expected: 8, late: 1, leftOut: 0, unexcused: 1 });
    expect(getAttendanceShare(count)).toBe(0.75);
  });

  it("asks for 380 sessions and calls its terms by their names", () => {
    expect(countYear({ grade: "5", minutesADay: 390, rules: ENGLAND })).toMatchObject([
      { need: 380, unit: "sessions" },
    ]);

    expect(ENGLAND.terms.map(({ name }) => name.en)).toStrictEqual([
      "Autumn term",
      "Spring term",
      "Summer term",
    ]);

    const place = findPlace({ code: "GB-ENG" });

    expect(matchTermChoice({ place, rules: ENGLAND })?.key).toBe("term");
  });

  it("keeps no student records until someone has read its privacy law", () => {
    expect(findPlace({ code: "GB-ENG" }).privacy).toBeUndefined();
  });
});

describe("attendance inside the mark", () => {
  const rules: YearRules = {
    ...BRAZIL,
    attendance: { ...BRAZIL.attendance, inMark: [{ ignoreExcused: true, weight: 0.1 }] },
  };

  it.each([
    ["never away", LESSONS, 6.3, "passed"],
    ["away with a reason", away({ excused: 200, expected: 1000 }), 6.3, "passed"],
    ["away without one", away({ expected: 1000, unexcused: 200 }), 6.1, "passed"],
  ])("%s", (_, attendance, mark, outcome) => {
    const result = getYearResult({
      attendance,
      grade: "6",
      rules,
      subjects: [subject("math", [5.9, 5.9, 5.9, 5.9])],
    });

    expect(result).toMatchObject({ outcome, subjects: [{ mark }] });
  });
});

describe("the year the law asks for", () => {
  it("counts Brazil's days and hours, and what two strike days leave to make up", () => {
    const strike = ["2027-08-03", "2027-08-04"].map((date) => ({
      date,
      kind: "no-class" as const,
    }));

    const recess = ["12", "13", "14", "15", "16", "19", "20", "21", "22", "23"].map((day) => ({
      date: `2027-07-${day}`,
      kind: "no-class" as const,
    }));

    const rules = { ...BRAZIL, days: [...recess, ...strike] };

    expect([BRAZIL.starts, BRAZIL.ends]).toStrictEqual(["2027-02-01", "2027-12-17"]);

    expect(countYear({ grade: "6", minutesADay: 240, rules: BRAZIL })).toMatchObject([
      { daysToMakeUp: 0, have: 224, need: 200, unit: "days" },
      { daysToMakeUp: 0, have: 896, need: 800, unit: "hours" },
    ]);

    expect(countYear({ grade: "EM1", minutesADay: 280, rules })).toMatchObject([
      { daysToMakeUp: 0, have: 212, need: 200, unit: "days" },
      { daysToMakeUp: 3, need: 1000, unit: "hours" },
    ]);
  });

  it("counts Texas in minutes", () => {
    expect([TEXAS.starts, TEXAS.ends]).toStrictEqual(["2026-08-24", "2027-05-28"]);

    expect(countYear({ grade: "5", minutesADay: 420, rules: TEXAS })).toMatchObject([
      { daysToMakeUp: 0, have: 192 * 420, need: 75_600, unit: "minutes" },
    ]);
  });

  it("knows Easter in any year", () => {
    const sundays = [2024, 2025, 2026, 2027, 2038].flatMap((year) =>
      findDates({ rule: { daysAfterEaster: 0 }, year }),
    );

    expect(sundays).toStrictEqual([
      "2024-03-31",
      "2025-04-20",
      "2026-04-05",
      "2027-03-28",
      "2038-04-25",
    ]);
  });
});

describe("what a school may change", () => {
  const brazil = findPlace({ code: "BR" });
  const texas = findPlace({ code: "US-TX" });

  function withMinimums(change: Partial<(typeof brazil.attendance.minimums)[number]>) {
    const minimums = brazil.attendance.minimums.map((minimum) => ({ ...minimum, ...change }));
    return { attendance: { ...brazil.attendance, minimums } };
  }

  function withCodes(change: Partial<(typeof brazil.attendance.codes)[number]>) {
    const codes = brazil.attendance.codes.map((code) => ({ ...code, ...change }));
    return { attendance: { ...brazil.attendance, codes } };
  }

  function withPass(pass: number): SchoolChanges {
    return {
      scales: texas.scales.map((scale) => (scale.kind === "number" ? { ...scale, pass } : scale)),
    };
  }

  function withAge(place: typeof brazil, changedKey: string): SchoolChanges {
    const stages = place.stages.map((stage) => ({
      ...stage,
      grades: stage.grades.map((grade) =>
        grade.key === changedKey ? { ...grade, age: 6 } : grade,
      ),
    }));

    return { stages };
  }

  it.each<[string, string, SchoolChanges]>([
    ["an older grade with a younger one's age", "BR", withAge(brazil, "EM1")],
    ["high school with a younger grade's age", "US-TX", withAge(texas, "9")],
    ["everyone passing, whatever they learned", "US-TX", { passing: [{ kind: "always" }] }],
    ["a lower minimum", "BR", withMinimums({ share: 0.7 })],
    ["no minimum", "BR", { attendance: { ...brazil.attendance, minimums: [] } }],
    ["a minimum that holds nobody", "BR", withMinimums({ decides: false, share: 0.8 })],
    ["a plan the law doesn't offer", "BR", withMinimums({ planFrom: 0.5, share: 0.8 })],
    ["a minimum counted another way", "BR", withMinimums({ over: "subject", share: 0.8 })],
    ["absences the law counts, left out", "BR", withCodes({ leftOut: true })],
    ["an absence that means present", "BR", withCodes({ meaning: "present" })],
    ["marks that hold a child in grade 1", "BR", { passing: [{ by: "subject", kind: "marks" }] }],
    ["fewer days", "BR", { minimums: [{ amount: 180, unit: "days" }] }],
    ["a credit for less than 70", "US-TX", withPass(60)],
  ])("can't go under the law: %s", (_, code, changes) => {
    expect(openYear({ changes, code, year: 2027 }).ok).toBe(false);
  });

  it.each<[string, string, SchoolChanges]>([
    ["a stricter minimum", "BR", withMinimums({ share: 0.8 })],
    ["a higher pass mark", "US-TX", withPass(75)],
    ["three terms", "BR", { terms: brazil.terms.slice(1) }],
  ])("can ask for more, or choose what the law leaves open: %s", (_, code, changes) => {
    expect(openYear({ changes, code, year: 2027 }).ok).toBe(true);
  });

  it("never lets AI past what the place allows, whatever the school calls the grade", () => {
    const grades = findPlace({ code: "BR" }).stages.flatMap((stage) => stage.grades);

    const help = (key: string) =>
      grades
        .filter((grade) => grade.key === key)
        .map((grade) => limitAiHelp({ asked: "on", code: "BR", grade }).help);

    const renamed = { age: 5, key: "pre-2", name: { pt: "Pré II" }, short: "Pré II" };

    expect(["pequenas", "5", "6", "EM1"].flatMap((key) => help(key))).toStrictEqual([
      "off",
      "off",
      "with-teacher",
      "with-teacher",
    ]);

    expect(limitAiHelp({ asked: "on", code: "BR", grade: renamed }).help).toBe("off");

    expect(limitAiHelp({ asked: "on", code: "BR", grade: { ...renamed, key: "9" } }).help).toBe(
      "off",
    );

    expect(limitAiHelp({ asked: "off", code: "KE", grade: renamed }).help).toBe("off");
    expect(Object.keys(BRAZIL)).not.toContain("ai");
  });

  it("keeps listening to what a student says apart from help that writes", () => {
    const grades = findPlace({ code: "BR" }).stages.flatMap((stage) => stage.grades);

    const listens = (code: string, keys: string[]) =>
      keys.map((key) => {
        const grade = grades.find((one) => one.key === key);
        return grade && limitAiHelp({ asked: "on", code, grade, use: "listening" }).help;
      });

    expect(listens("BR", ["pequenas", "5", "6", "EM1"])).toStrictEqual([
      "off",
      "with-teacher",
      "on",
      "on",
    ]);

    expect(listens("US", ["5", "6"])).toStrictEqual(["on", "on"]);
  });
});

describe("every place", () => {
  it.each([...PLACE_FILES.map(({ code }) => code), "KE", "US-OR", "JP-13"])(
    "%s opens a whole year with nothing added",
    (code) => {
      expect(openYear({ code, year: 2027 })).toMatchObject({ ok: true });
    },
  );
});
