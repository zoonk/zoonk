import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { addIsoDays, parseIsoDay } from "@zoonk/utils/calendar-day";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { type OneSchool, closeTerms, writeColumns } from "../_test-utils/term-marks";
import { ready } from "../_test-utils/test-school";
import { writeItems } from "../_test-utils/written-item";
import { askSchool } from "../access/run-school-capability";
import { buildCalendar } from "../places/calendar";
import { hasClasses } from "../places/cycle";
import { type YearRules } from "../places/year-schema";
import { readYear } from "../years/saved-year";
import { seeDiary, seeDiaryToPrint } from "./see-diary";
import { toDiary } from "./to-diary";

const ANA = ["Ana", "Sol"] as const;
const BO = ["Bo", "Lund"] as const;
const DEE = ["Dee", "Haddad"] as const;
const CLASS = "6A";

const goTo = (day: string) => vi.setSystemTime(new Date(`${day}T18:00:00Z`));

describe("a class diary", () => {
  let school: OneSchool;
  let rules: YearRules;
  let days: string[];
  let teacher: Awaited<ReturnType<typeof userFixture>>;

  const read = async (input = {}) =>
    (await ready(askSchool(seeDiary, { classId: school.classId(CLASS), ...input })))!;

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2026-10-01T15:00:00Z"), toFake: ["Date"] });
    teacher = await userFixture({ name: "Grace Lin" });

    school = await makeOneSchool({
      classes: [
        { grade: "6", name: CLASS, students: [ANA, BO, DEE], subjects: ["math", "science"] },
      ],
      staff: [
        {
          email: teacher.email,
          name: ["Grace", "Lin"],
          place: { inClass: CLASS, subject: "math" },
          role: "teacher",
        },
      ],
    });

    ({ rules } = await school.within((db) => readYear(db, school.yearId)));

    days = buildCalendar({ grade: "6", rules })
      .filter((day) => hasClasses(day))
      .map(({ date }) => date);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says who was there, leaves a day nobody took empty and a day before somebody came crossed", async () => {
    const [first = "", second = "", third = "", fourth = "", fifth = ""] = days;
    const classId = school.classId(CLASS);
    const items = await writeItems();
    goTo(fifth);

    await school.within(async (db) => {
      await db
        .update(tables.schoolClasses)
        .set({ createdAt: parseIsoDay(first) })
        .where(eq(tables.schoolClasses.id, classId));

      await db
        .update(tables.enrollments)
        .set({ startsOn: parseIsoDay(third) })
        .where(eq(tables.enrollments.id, school.enrollmentId(DEE)));

      const roll = (day: string, present: readonly (readonly [string, string])[]) => ({
        classId,
        day: parseIsoDay(day),
        expected: present.map((name) => school.enrollmentId(name)),
        id: randomUUID(),
        takenAt: parseIsoDay(day),
      });

      const one = roll(first, [ANA, BO]);
      const three = roll(third, [ANA, BO, DEE]);
      await db.insert(tables.attendanceRolls).values([one, three]);

      await db.insert(tables.attendanceMarks).values([
        {
          classId,
          code: "unexcused",
          enrollmentId: school.enrollmentId(ANA),
          meaning: "unexcused",
          rollId: one.id,
        },
        {
          classId,
          code: "excused",
          enrollmentId: school.enrollmentId(BO),
          meaning: "excused",
          rollId: three.id,
        },
      ]);

      const classSubjectId = school.subjectId(CLASS, "math");

      await db.insert(tables.classSessions).values([
        { classSubjectId, day: parseIsoDay(first), itemIds: [items.first], state: "taught" },
        { classSubjectId, day: parseIsoDay(second), state: "skipped" },
        { classSubjectId, day: parseIsoDay(fourth), itemIds: [items.first], state: "planned" },
      ]);
    });

    const { documents } = await read({ classSubjectId: school.subjectId(CLASS, "math") });
    const [math] = documents;
    const cellsOf = new Map<string, string[]>();

    for (const { cells, name } of math?.months.flatMap(({ rows }) => rows) ?? []) {
      cellsOf.set(name, [...(cellsOf.get(name) ?? []), ...cells]);
    }

    expect(documents).toHaveLength(1);
    expect(math?.teachers).toStrictEqual(["Grace Lin"]);

    expect(Object.fromEntries(cellsOf)).toStrictEqual({
      "Ana Sol": ["A", "", "•", ""],
      "Bo Lund": ["•", "", "E", ""],
      "Dee Haddad": ["–", "–", "•", ""],
    });

    // Planned isn't taught: that day's line is left to write on, as is the one nobody planned.
    expect(
      math?.taught.map(({ day, isSkipped, items: own }) => [
        day,
        isSkipped,
        own.map(({ id }) => id),
      ]),
    ).toStrictEqual([
      [first, false, [items.first]],
      [second, true, []],
      [third, false, []],
      [fourth, false, []],
    ]);
  });

  it("tells apart who's out of the class, who's excused from the day and who nobody asked about", async () => {
    const [first = "", second = "", third = ""] = days;
    const classId = school.classId(CLASS);
    goTo(third);

    await school.within(async (db) => {
      await db
        .update(tables.schoolClasses)
        .set({ createdAt: parseIsoDay(first) })
        .where(eq(tables.schoolClasses.id, classId));

      await db
        .update(tables.enrollments)
        .set({ startsOn: parseIsoDay(second) })
        .where(eq(tables.enrollments.id, school.enrollmentId(DEE)));

      const roll = (day: string, students: readonly (typeof ANA | typeof BO)[]) => ({
        classId,
        day: parseIsoDay(day),
        expected: students.map((name) => school.enrollmentId(name)),
        id: randomUUID(),
        takenAt: parseIsoDay(day),
      });

      const one = roll(first, [ANA, BO]);
      await db.insert(tables.attendanceRolls).values([one, roll(second, [ANA, BO])]);

      await db
        .insert(tables.attendanceMarks)
        .values({
          classId,
          code: "not-expected",
          enrollmentId: school.enrollmentId(ANA),
          meaning: "notExpected",
          rollId: one.id,
        });
    });

    const facts = await read({ classSubjectId: school.subjectId(CLASS, "math") });
    const [document] = facts.documents;
    const paper = document && toDiary({ document, facts });

    // The third day is today, which nobody owes yet. On the second, Dee was in the class and nobody asked.
    expect(document?.months[0]?.times.map(({ day, isWhole }) => [day, isWhole])).toStrictEqual([
      [first, true],
      [second, false],
    ]);

    expect(
      paper?.months[0]?.rows.map(({ cells, missed, name }) => [name, cells, missed]),
    ).toStrictEqual([
      ["Dee Haddad", ["–", ""], 0],
      ["Bo Lund", ["•", "•"], 0],
      ["Ana Sol", ["N", "•"], 0],
    ]);

    expect(paper?.legend).toStrictEqual([
      { code: "•", label: "Here" },
      { code: "N", label: "Not expected" },
      { code: "–", label: "Not in the class" },
    ]);
  });

  it("is signed by who taught most of the term, whoever stood in for a day", async () => {
    const [first = "", second = "", third = "", fourth = ""] = days;
    const classSubjectId = school.subjectId(CLASS, "math");
    goTo(fourth);

    const signs = async () => {
      const { documents } = await read({ classSubjectId });
      return documents.map(({ teachers }) => teachers);
    };

    await school.within(async (db) => {
      const { id: personId } = foundRow(
        await db
          .insert(tables.schoolPeople)
          .values({ familyName: "Reed", givenName: "Pat", searchName: "pat reed" })
          .returning(),
      );

      await db
        .insert(tables.schoolRoles)
        .values({
          classSubjectId,
          endsAt: new Date(`${second}T22:00:00Z`),
          personId,
          reach: "classSubject",
          role: "substitute",
          startsAt: new Date(`${second}T13:00:00Z`),
        });

      await db
        .insert(tables.classSessions)
        .values(
          [first, second, third].map((day) => ({
            classSubjectId,
            day: parseIsoDay(day),
            state: "taught" as const,
          })),
        );
    });

    await expect(signs()).resolves.toStrictEqual([["Grace Lin"]]);

    // Had the substitute given two of the three, the paper would be theirs.
    await school.within((db) =>
      db
        .update(tables.schoolRoles)
        .set({ endsAt: new Date(`${third}T22:00:00Z`) })
        .where(eq(tables.schoolRoles.role, "substitute")),
    );

    await expect(signs()).resolves.toStrictEqual([["Pat Reed"]]);
  });

  it("prints a closed term as it was closed, and a teacher only their own subject", async () => {
    const [term] = rules.terms;
    goTo(term?.ends ?? "");

    const marks = [
      [ANA, 85],
      [BO, 92],
      [DEE, 71],
    ] as const;

    const termKey = term?.key ?? "";

    const [columnId = ""] = await writeColumns(school, [
      { className: CLASS, marks, subject: "math", termKey, title: "Fractions" },
      { className: CLASS, marks, subject: "science", termKey, title: "Rivers" },
    ]);

    const open = await read();

    const resultsOf = ({ documents }: typeof open) =>
      documents.flatMap((one) => one.marks.flatMap(({ rows }) => rows.map(({ result }) => result)));

    // An open term's sum isn't anybody's grade yet.
    expect(new Set(resultsOf(open))).toStrictEqual(new Set([""]));

    await closeTerms({ className: CLASS, school, subject: "math", termKeys: [termKey] });

    await school.within((db) =>
      db
        .update(tables.markColumns)
        .set({ title: "Renamed" })
        .where(eq(tables.markColumns.id, columnId))
        .returning()
        .then(foundRow),
    );

    await signInToSchool(teacher);
    goTo(addIsoDays({ day: term?.ends ?? "", days: 1 }));
    const { documents, mayPrintAll, subjects } = await read({ term: termKey });

    expect(subjects.map(({ key }) => key)).toStrictEqual(["math"]);
    expect(mayPrintAll).toBe(false);

    expect(documents.flatMap((one) => one.marks)).toStrictEqual([
      {
        classSubjectId: school.subjectId(CLASS, "math"),
        columns: [{ title: "Fractions", weight: 1 }],
        comments: [],
        legend: [],
        rows: [
          expect.objectContaining({ cells: ["71 C"], name: "Dee Haddad", result: "71 C" }),
          expect.objectContaining({ cells: ["92 A"], name: "Bo Lund", result: "92 A" }),
          expect.objectContaining({ cells: ["85 B"], name: "Ana Sol", result: "85 B" }),
        ],
      },
    ]);

    const other = await askSchool(seeDiary, {
      classId: school.classId(CLASS),
      classSubjectId: school.subjectId(CLASS, "science"),
    });

    expect(other).toStrictEqual({ data: null, status: "ready" });
  });

  it("prints what a subject graded on levels was closed with", async () => {
    const levels = [
      { key: "needs-help", label: { en: "Needs help" }, value: 1 },
      { key: "satisfactory", label: { en: "Satisfactory" }, value: 2 },
      { key: "excellent", label: { en: "Excellent" }, value: 3 },
    ];

    const rubric = await makeOneSchool({
      classes: [{ grade: "6", name: CLASS, students: [ANA, BO], subjects: ["math"] }],
      place: "US",
      rules: { scales: [{ key: "rubric", kind: "levels", levels, pass: "satisfactory" }] },
    });

    const [term] = rules.terms;
    const termKey = term?.key ?? "";
    goTo(term?.ends ?? "");

    await writeColumns(rubric, [
      {
        className: CLASS,
        marks: [
          [ANA, "satisfactory"],
          [BO, "excellent"],
        ],
        subject: "math",
        termKey,
      },
    ]);

    await closeTerms({ className: CLASS, school: rubric, subject: "math", termKeys: [termKey] });

    const diary = await ready(
      askSchool(seeDiary, { classId: rubric.classId(CLASS), term: termKey }),
    );

    expect(diary?.documents[0]?.marks[0]?.rows).toMatchObject([
      { cells: ["Excellent"], name: "Bo Lund", result: "Excellent" },
      { cells: ["Satisfactory"], name: "Ana Sol", result: "Satisfactory" },
    ]);
  });

  it("keeps a counselor who also teaches one subject to that one", async () => {
    await school.within((db) =>
      db
        .insert(tables.schoolRoles)
        .values({ personId: school.personId(["Grace", "Lin"]), reach: "school", role: "counselor" })
        .returning()
        .then(foundRow),
    );

    await signInToSchool(teacher);
    const { subjects } = await read();
    const file = await askSchool(seeDiaryToPrint, { classId: school.classId(CLASS) });

    expect(subjects.map(({ key }) => key)).toStrictEqual(["math"]);
    expect(file.status).toBe("notFound");
  });

  it("isn't there while the school has attendance turned off", async () => {
    const classId = school.classId(CLASS);

    await school.within(async (db) => {
      const { settings } = foundRow(
        await db.query.schools.findFirst({ where: { id: school.schoolId } }),
      );

      await db
        .update(tables.schools)
        .set({ settings: { ...(settings as object), toolsOff: ["attendance"] } })
        .where(eq(tables.schools.id, school.schoolId));
    });

    const seen = await askSchool(seeDiary, { classId });
    const file = await askSchool(seeDiaryToPrint, { classId });

    expect(seen).toStrictEqual({ data: null, status: "ready" });
    expect(file).toMatchObject({ data: { mayPrint: false } });
  });
});
