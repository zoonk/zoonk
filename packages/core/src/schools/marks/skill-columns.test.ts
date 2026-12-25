import { eq, foundRow, tables } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type OneSchool, closeTerms } from "../_test-utils/term-marks";
import { ready } from "../_test-utils/test-school";
import { writeItems } from "../_test-utils/written-item";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { changeClass } from "../classes/change-class";
import { seeDiary } from "../diary/see-diary";
import { changeStudentGrade } from "../people/change-grade";
import { moveStudent } from "../people/enrollments";
import { type SchoolChanges } from "../places/place-schema";
import { type YearRules } from "../places/year-schema";
import { readYear } from "../years/saved-year";
import { closeTerm } from "./close-term";
import { addMarkColumn } from "./columns";
import { closeClassYear, seePapers } from "./papers";
import { toReportCard } from "./report-card";
import { saveMarks } from "./save-marks";
import { seeGrades } from "./see-grades";
import { addSkillColumns, seeSkillsToGrade } from "./skill-columns";

const ANA = ["Ana", "Sol"] as const;
const BO = ["Bo", "Lund"] as const;
const CLASS = "6A";
const OTHER = "6B";
const HABIT = "Works well with others";

const LEVELS: SchoolChanges["scales"] = [
  {
    better: "higher",
    for: ["elementary"],
    key: "0-100",
    kind: "number",
    max: 100,
    min: 0,
    pass: 60,
    step: 1,
  },
  {
    key: "levels",
    kind: "levels",
    levels: [
      { key: "beginning", label: { en: "Beginning" }, value: 1 },
      { key: "developing", label: { en: "Developing" }, value: 2 },
      { key: "proficient", label: { en: "Proficient" }, value: 3 },
    ],
    pass: "developing",
  },
];

/** The place's own suggestion, which no school has until it turns habits on. */
const HABIT_LEVELS = [
  { key: "needs-improvement", label: { en: "Needs improvement" }, value: 1 },
  { key: "satisfactory", label: { en: "Satisfactory" }, value: 2 },
  { key: "excellent", label: { en: "Excellent" }, value: 3 },
];

const goToEnd = ({ ends }: YearRules["terms"][number]) =>
  vi.setSystemTime(new Date(`${ends}T18:00:00Z`));

/** One student's levels in one term, by the column's title. */
async function giveLevels({
  classSubjectId,
  levels,
  school,
  student,
  termKey,
}: {
  classSubjectId: string;
  levels: Record<string, number | string>;
  school: OneSchool;
  student: typeof ANA | typeof BO;
  termKey: string;
}) {
  const { columns } = await ready(askSchool(seeGrades, { classSubjectId }));

  const saved = await changeSchool(saveMarks, {
    classSubjectId,
    marks: columns
      .filter((column) => column.termKey === termKey && levels[column.title])
      .map(({ id, title }) => ({
        columnId: id,
        enrollmentId: school.enrollmentId(student),
        typed: { is: "mark" as const, value: levels[title] ?? "" },
        was: { is: "blank" as const },
      })),
  });

  expect(saved.status).toBe("ready");
}

/** A number in the first column of a kind that has levels. */
async function typeNumber({
  classSubjectId,
  kind,
  student,
  value,
}: {
  classSubjectId: string;
  kind: "habit" | "skill";
  student: string;
  value: number;
}) {
  const { columns } = await ready(askSchool(seeGrades, { classSubjectId }));

  return changeSchool(saveMarks, {
    classSubjectId,
    marks: [
      {
        columnId: columns.find((column) => column.kind === kind)?.id ?? "",
        enrollmentId: student,
        typed: { is: "mark", value },
        was: { is: "blank" },
      },
    ],
  });
}

function twoOf<Thing>([first, second]: readonly Thing[]): [Thing, Thing] {
  if (!first || !second) {
    throw new Error("Expected two");
  }

  return [first, second];
}

async function listSkills(classSubjectId: string) {
  const { skills } = await ready(askSchool(seeSkillsToGrade, { classSubjectId }));
  return twoOf(skills);
}

describe("reports by skill", () => {
  let items: Awaited<ReturnType<typeof writeItems>>;

  async function makeSchool(rules: SchoolChanges) {
    const school = await makeOneSchool({
      classes: [
        { grade: "6", name: CLASS, students: [ANA, BO], subjects: ["math"] },
        { grade: "6", name: OTHER, students: [], subjects: ["math"] },
      ],
      place: "US",
      rules,
    });

    const classSubjectId = school.subjectId(CLASS, "math");

    await school.within((db) =>
      db
        .update(tables.classSubjects)
        .set({ grades: [{ curriculum: items.curriculum, grade: "6" }] })
        .where(eq(tables.classSubjects.id, classSubjectId))
        .returning()
        .then(foundRow),
    );

    const { rules: opened } = await school.within((db) => readYear(db, school.yearId));
    return { classSubjectId, opened, school };
  }

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2026-10-01T15:00:00Z"), toFake: ["Date"] });
    items = await writeItems();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps a level for each skill, term beside term, and makes nothing of them", async () => {
    const { classSubjectId, opened, school } = await makeSchool({
      reportCard: {
        bySkill: [{ for: ["6"] }],
        every: "term",
        habits: [{ levels: HABIT_LEVELS }],
        shows: ["bands"],
      },
      scales: LEVELS,
    });

    const [fall, spring] = twoOf(opened.terms);

    const [first, second] = await listSkills(classSubjectId);
    const ids = [first.id, second.id];

    const add = (termKey: string, itemIds: string[]) =>
      changeSchool(addSkillColumns, { classSubjectId, habits: [HABIT], itemIds, termKey });

    await add(fall.key, ids);
    // Pressed twice, it's still one column each.
    await add(fall.key, ids);
    goToEnd(fall);

    const inFall = { classSubjectId, school, termKey: fall.key };
    const all = { [HABIT]: "excellent", [first.title]: "developing", [second.title]: "beginning" };
    await giveLevels({ ...inFall, levels: all, student: BO });

    await giveLevels({
      ...inFall,
      levels: { [HABIT]: "excellent", [first.title]: "developing" },
      student: ANA,
    });

    // Bo has a level in the second skill, so Ana is owed one like any mark.
    const early = await changeSchool(closeTerm, { classSubjectId, termKey: fall.key });

    expect(early).toMatchObject({ reason: "missing" });

    await giveLevels({ ...inFall, levels: { [second.title]: "beginning" }, student: ANA });
    await closeTerms({ className: CLASS, school, subject: "math", termKeys: [fall.key] });

    await school.within((db) =>
      db
        .update(tables.markColumns)
        .set({ title: "Renamed" })
        .where(eq(tables.markColumns.termKey, fall.key)),
    );

    await add(spring.key, [first.id]);
    goToEnd(spring);

    const inSpring = { classSubjectId, school, termKey: spring.key };
    const better = { [HABIT]: "excellent", [first.title]: "proficient" };
    await giveLevels({ ...inSpring, levels: better, student: ANA });
    await giveLevels({ ...inSpring, levels: better, student: BO });
    await closeTerms({ className: CLASS, school, subject: "math", termKeys: [spring.key] });

    const { facts } = await ready(askSchool(seePapers, { classId: school.classId(CLASS) }));
    const student = facts.students.find(({ name }) => name === "Ana Sol");
    const card = student && toReportCard({ facts, student, termKey: null });

    expect(student?.subjects[0]?.terms[fall.key]?.value).toBeNull();
    expect(card?.rows).toStrictEqual([]);
    expect(card?.skillColumns).toHaveLength(2);

    expect(card?.skills).toStrictEqual([
      {
        heading: "Mathematics",
        rows: [
          { label: first.title, values: ["Developing", "Proficient"] },
          { label: second.title, values: ["Beginning", "–"] },
        ],
      },
      { heading: "Habits of work", rows: [{ label: HABIT, values: ["E", "E"] }] },
    ]);

    // Nobody could stay in the grade, so the paper announces no pass.
    await ready(changeSchool(closeClassYear, { classId: school.classId(CLASS) }));
    const ended = await ready(askSchool(seePapers, { classId: school.classId(CLASS) }));

    expect(ended.facts.students.map(({ outcome }) => outcome)).toStrictEqual([null, null]);
  });

  it("asks each grade of one class only for what it's marked on", async () => {
    const { classSubjectId, opened, school } = await makeSchool({
      reportCard: { bySkill: [{ for: ["6"] }], every: "term", shows: ["bands"] },
      scales: LEVELS,
    });

    const [fall] = twoOf(opened.terms);
    const inFall = { classSubjectId, termKey: fall.key };
    const classId = school.classId(CLASS);
    await ready(changeSchool(changeClass, { classId, gradeKeys: ["5", "6"] }));

    await ready(
      changeSchool(changeStudentGrade, {
        enrollmentId: school.enrollmentId(BO),
        gradeKey: "5",
        was: "6",
      }),
    );

    const [first] = await listSkills(classSubjectId);
    await ready(changeSchool(addSkillColumns, { ...inFall, habits: [], itemIds: [first.id] }));

    await ready(
      changeSchool(addMarkColumn, {
        ...inFall,
        source: { is: "byHand" },
        title: "Project",
        weight: 1,
      }),
    );

    goToEnd(fall);

    const wrong = await typeNumber({
      classSubjectId,
      kind: "skill",
      student: school.enrollmentId(BO),
      value: 84,
    });

    expect(wrong).toMatchObject({ reason: "notOnScale" });

    const give = { classSubjectId, school, termKey: fall.key };
    await giveLevels({ ...give, levels: { [first.title]: "developing" }, student: ANA });
    await giveLevels({ ...give, levels: { Project: 84 }, student: BO });
    await closeTerms({ className: CLASS, school, subject: "math", termKeys: [fall.key] });

    const { facts } = await ready(askSchool(seePapers, { classId }));

    const cards = facts.students.map((student) => {
      const { rows, skills } = toReportCard({ facts, student, termKey: fall.key });
      return [student.name, rows.map(({ values }) => values), skills.flatMap((one) => one.rows)];
    });

    expect(cards).toStrictEqual([
      ["Bo Lund", [["84"]], []],
      ["Ana Sol", [], [{ label: first.title, values: ["Developing"] }]],
    ]);
  });

  it.each([
    ["the last class's, when both teachers gave one", "needs-improvement", "excellent", "E"],
    ["the last class's, when only that teacher did", null, "excellent", "E"],
    ["the first class's, when the last teacher didn't", "needs-improvement", null, "N"],
  ])("prints for somebody who changed class %s", async (_, inFirst, inLast, printed) => {
    const { opened, school } = await makeSchool({
      reportCard: { every: "term", habits: [{ levels: HABIT_LEVELS }], shows: ["bands"] },
    });

    const [{ ends, key: termKey }] = twoOf(opened.terms);

    const rate = async (className: string, level: string | null) => {
      const classSubjectId = school.subjectId(className, "math");
      const asked = { classSubjectId, habits: [HABIT], itemIds: [], termKey };
      await ready(changeSchool(addSkillColumns, asked));
      const { columns, students } = await ready(askSchool(seeGrades, { classSubjectId }));

      await ready(
        changeSchool(saveMarks, {
          classSubjectId,
          marks: [
            {
              columnId: columns[0]?.id ?? "",
              enrollmentId:
                students.find(({ name }) => name.full === "Ana Sol")?.enrollmentId ?? "",
              typed: level ? { is: "mark", value: level } : { is: "excused" },
              was: { is: "blank" },
            },
          ],
        }),
      );
    };

    await rate(CLASS, inFirst);
    vi.setSystemTime(new Date("2026-11-02T18:00:00Z"));
    const classId = school.classId(OTHER);
    const move = { classId, from: "2026-11-02", personId: school.personId(ANA) };
    await ready(changeSchool(moveStudent, move));
    await rate(OTHER, inLast);
    vi.setSystemTime(new Date(`${ends}T18:00:00Z`));
    await closeTerms({ className: OTHER, school, subject: "math", termKeys: [termKey] });

    const { facts } = await ready(askSchool(seePapers, { classId }));
    const [student] = facts.students;
    const card = student && toReportCard({ facts, student, termKey });

    expect(card?.skills).toStrictEqual([
      { heading: "Habits of work", rows: [{ label: HABIT, values: [printed] }] },
    ]);
  });

  it("puts habits of work beside a grade out of 100, on levels of their own", async () => {
    const { classSubjectId, opened, school } = await makeSchool({
      reportCard: { every: "term", habits: [{ levels: HABIT_LEVELS }], shows: ["bands"] },
    });

    const [fall] = twoOf(opened.terms);
    const inFall = { classSubjectId, termKey: fall.key };

    await ready(
      changeSchool(addMarkColumn, {
        ...inFall,
        source: { is: "byHand" },
        title: "Project",
        weight: 1,
      }),
    );

    await ready(changeSchool(addSkillColumns, { ...inFall, habits: [HABIT], itemIds: [] }));
    goToEnd(fall);

    const give = (student: typeof ANA | typeof BO, levels: Record<string, number | string>) =>
      giveLevels({ classSubjectId, levels, school, student, termKey: fall.key });

    await give(BO, { [HABIT]: "excellent", Project: 70 });
    await give(ANA, { Project: 90 });

    // A habit is owed like any mark, and a number is none of its levels.
    const early = await changeSchool(closeTerm, inFall);

    expect(early).toMatchObject({ reason: "missing" });

    const wrong = await typeNumber({
      classSubjectId,
      kind: "habit",
      student: school.enrollmentId(ANA),
      value: 90,
    });

    expect(wrong).toMatchObject({ reason: "notOnScale" });

    await give(ANA, { [HABIT]: "satisfactory" });
    await closeTerms({ className: CLASS, school, subject: "math", termKeys: [fall.key] });

    const { facts } = await ready(askSchool(seePapers, { classId: school.classId(CLASS) }));
    const student = facts.students.find(({ name }) => name === "Ana Sol");
    const card = student && toReportCard({ facts, student, termKey: fall.key });

    expect(student?.subjects[0]?.terms[fall.key]?.value).toBe(90);

    expect(card).toMatchObject({
      rows: [{ label: "Mathematics", values: ["90", "A"] }],
      skillKey: [
        { code: "E", label: "Excellent" },
        { code: "S", label: "Satisfactory" },
        { code: "N", label: "Needs improvement" },
      ],
      skills: [{ heading: "Habits of work", rows: [{ label: HABIT, values: ["S"] }] }],
    });

    const diary = await ready(
      askSchool(seeDiary, { classId: school.classId(CLASS), classSubjectId, term: fall.key }),
    );

    expect(diary?.documents[0]?.marks[0]).toMatchObject({
      legend: [{ code: "E" }, { code: "S" }, { code: "N" }],
      rows: [
        { cells: ["70 C", "E"], result: "70 C" },
        { cells: ["90 A", "S"], result: "90 A" },
      ],
    });
  });

  it("isn't for grades whose school turned neither on", async () => {
    const { classSubjectId, opened } = await makeSchool({});
    const termKey = opened.terms[0]?.key ?? "";
    const { skills } = await ready(askSchool(seeSkillsToGrade, { classSubjectId }));

    expect(skills).toStrictEqual([]);

    const add = (asked: { habits: string[]; itemIds: string[] }) =>
      changeSchool(addSkillColumns, { classSubjectId, termKey, ...asked });

    await expect(add({ habits: [], itemIds: [items.first] })).resolves.toMatchObject({
      reason: "notBySkill",
    });

    await expect(add({ habits: [HABIT], itemIds: [] })).resolves.toMatchObject({
      reason: "noHabits",
    });
  });
});
