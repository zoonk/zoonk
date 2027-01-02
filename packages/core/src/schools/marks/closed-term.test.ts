import { eq, foundRow, tables } from "@zoonk/db";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInWithSchoolSession } from "../_test-utils/sign-in";
import { type OneSchool, closeTerms, writeColumns, writeDays } from "../_test-utils/term-marks";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { changeClass } from "../classes/change-class";
import { readStudents } from "../data/read-students";
import { changeStudentGrade } from "../people/change-grade";
import { moveStudent } from "../people/enrollments";
import { type YearRules } from "../places/year-schema";
import { countMarks } from "../results/count-results";
import { toJson } from "../work/to-json";
import { readYear } from "../years/saved-year";
import { changeClosedMark, closeTerm, shareTerm } from "./close-term";
import { changeMarkColumn, removeMarkColumn } from "./columns";
import { closeClassYear, seePapers } from "./papers";
import { saveMarks } from "./save-marks";
import { seeGrades } from "./see-grades";
import { shareYear } from "./share-year";
import { seeSharedMarks } from "./shared-marks";

type Name = readonly [string, string];

const ANA: Name = ["Ana", "Sol"];
const BO: Name = ["Bo", "Lund"];
const DEE: Name = ["Dee", "Haddad"];
const WHY = "Two marks were swapped";
const BLANK = { is: "blank" } as const;
const mark = (value: number) => ({ is: "mark", value }) as const;
const SEVENTH_GRADERS: Name[] = ["Ed", "Flo", "Gus", "Hal"].map((name) => [name, "Oak"]);
/** Terms close one after another, and then the year. */
const A_WHOLE_YEAR_MS = 60_000;

describe("a closed term", { timeout: A_WHOLE_YEAR_MS }, () => {
  let school: OneSchool;
  let rules: YearRules;

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2026-10-01T15:00:00Z"), toFake: ["Date"] });

    school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [ANA, BO], subjects: ["math"] },
        { grade: "6", name: "6B", students: [DEE], subjects: ["math"] },
        { grade: "7", name: "7A", students: SEVENTH_GRADERS, subjects: ["math"] },
      ],
      staff: [{ name: ["Carl", "Yoon"], role: "counselor" }],
    });

    ({ rules } = await school.within((db) => readYear(db, school.yearId)));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const subjectId = (className: string) => school.subjectId(className, "math");

  const goTo = async (moment: string) => {
    vi.setSystemTime(new Date(moment));
    await school.signInAgain();
  };

  const goToEndOf = (termKey: string) =>
    goTo(`${rules.terms.find(({ key }) => key === termKey)?.ends}T18:00:00Z`);

  const move = (className: string, from: string) =>
    ready(
      changeSchool(moveStudent, {
        classId: school.classId(className),
        from,
        personId: school.personId(ANA),
      }),
    );

  const readAna = async (className: string) => {
    const { students } = await ready(
      askSchool(seeGrades, { classSubjectId: subjectId(className) }),
    );

    const ana = students.find(({ personId }) => personId === school.personId(ANA));

    if (!ana) {
      throw new Error("Expected Ana in the class");
    }

    return ana;
  };

  const share = async (className: string, termKey: string) => {
    const asked = { classSubjectId: subjectId(className), termKey };
    const { studentSeesAt } = await ready(changeSchool(shareTerm, asked));
    await goTo(studentSeesAt);
  };

  /** What Ana reads of her grades, and then the principal is back. */
  const readOwn = async () => {
    const personId = school.personId(ANA);
    await signInWithSchoolSession({ personId, schoolId: school.schoolId });
    const seen = await ready(askSchool(seeSharedMarks, { personId }));
    await school.signInAgain();
    return seen;
  };

  const readPaper = async (className: string) => {
    const { facts } = await ready(askSchool(seePapers, { classId: school.classId(className) }));
    return facts.students.find(({ personId }) => personId === school.personId(ANA));
  };

  const correct = ({
    className = "6A",
    columnId,
    enrollmentId = school.enrollmentId(ANA),
    typed,
    was,
  }: {
    className?: string;
    columnId: string;
    enrollmentId?: string;
    typed: { is: "excused" } | { is: "mark"; value: number };
    was: number;
  }) =>
    changeSchool(changeClosedMark, {
      classSubjectId: subjectId(className),
      mark: { columnId, enrollmentId, typed, was: mark(was) },
      why: WHY,
    });

  it("is put right with its year in the class that closed them, wherever the mark was given", async () => {
    const [first = ""] = await writeColumns(school, [
      {
        className: "6A",
        marks: [
          [ANA, 40],
          [BO, 80],
        ],
        subject: "math",
        termKey: "1",
      },
      { className: "6B", marks: [[DEE, 80]], subject: "math", termKey: "1" },
    ]);

    await goToEndOf("1");
    await closeTerms({ className: "6A", school, subject: "math", termKeys: ["1"] });
    await closeTerms({ className: "6B", school, subject: "math", termKeys: ["1"] });
    const second = rules.terms[1]?.starts ?? "";
    await goTo(`${second}T18:00:00Z`);
    await move("6B", second);
    const { enrollmentId } = await readAna("6B");

    const inB = {
      ...school,
      enrollmentId: (name: Name) => (name === ANA ? enrollmentId : school.enrollmentId(name)),
    };

    await writeColumns(inB, [
      {
        className: "6B",
        marks: [
          [ANA, 80],
          [DEE, 80],
        ],
        subject: "math",
        termKey: "2",
      },
    ]);

    await writeDays({
      className: "6B",
      days: 5,
      missed: [],
      rules,
      school: inB,
      students: [ANA, DEE],
    });

    await goToEndOf("2");
    const classId = school.classId("6B");
    await closeTerms({ className: "6B", school, subject: "math", termKeys: ["2"] });
    await share("6A", "1");
    await share("6B", "2");
    await ready(changeSchool(closeClassYear, { classId }));
    const { familySeesAt } = await ready(changeSchool(shareYear, { classId }));
    await goTo(familySeesAt);

    await expect(readPaper("6B")).resolves.toMatchObject({
      outcome: "failed",
      subjects: [{ year: 60 }],
    });

    await ready(correct({ columnId: first, typed: mark(100), was: 40 }));

    await expect(readPaper("6B")).resolves.toMatchObject({
      outcome: "passed",
      subjects: [{ year: 90 }],
    });

    // Her year is shared again at the next calm hour, and her teacher has nothing to tell her first.
    vi.setSystemTime(new Date(Date.now() + 24 * 60 * 60_000));

    await expect(readOwn()).resolves.toMatchObject({
      isYearForTeacher: false,
      paper: { students: [{ outcome: "passed" }] },
    });
  });

  it("counts each mark once for somebody who left the class and came back", async () => {
    const [before = ""] = await writeColumns(school, [
      { className: "6A", marks: [[ANA, 80]], subject: "math", termKey: "1", title: "Quiz" },
    ]);

    await move("6B", "2026-10-05");
    await goTo("2026-10-20T18:00:00Z");
    await move("6A", "2026-10-20");
    const { enrollmentId } = await readAna("6A");

    const [after = ""] = await writeColumns(
      {
        ...school,
        enrollmentId: (name) => (name === ANA ? enrollmentId : school.enrollmentId(name)),
      },
      [
        {
          className: "6A",
          marks: [
            [ANA, 100],
            [BO, 70],
          ],
          subject: "math",
          termKey: "1",
          title: "Test",
        },
      ],
    );

    const classSubjectId = subjectId("6A");

    // Her first quiz is on her row, and correcting it there doesn't make a second one.
    await ready(
      changeSchool(saveMarks, {
        classSubjectId,
        marks: [
          { columnId: before, enrollmentId, typed: mark(90), was: mark(80) },
          { columnId: before, enrollmentId: school.enrollmentId(BO), typed: mark(70), was: BLANK },
        ],
      }),
    );

    await expect(readAna("6A")).resolves.toMatchObject({ terms: { 1: { value: 95 } } });

    await goToEndOf("1");
    await closeTerms({ className: "6A", school, subject: "math", termKeys: ["1"] });
    await ready(correct({ columnId: after, enrollmentId, typed: mark(60), was: 100 }));
    await share("6A", "1");
    const { terms } = await readOwn();
    const [math] = terms[0]?.subjects ?? [];

    expect(math?.value).toBe(75);

    expect(
      Object.fromEntries(math?.parts.map(({ cell, title }) => [title, cell.value]) ?? []),
    ).toStrictEqual({ Quiz: 90, Test: 60 });

    expect(math?.parts).toHaveLength(2);
  });

  it("doesn't move when anything it was made from changes, in the class she left too", async () => {
    const [quiz = "", project = ""] = await writeColumns(school, [
      {
        className: "6A",
        marks: [[ANA, 40]],
        subject: "math",
        termKey: "1",
        title: "Quiz",
        weight: 2,
      },
      { className: "6A", marks: [[ANA, 70]], subject: "math", termKey: "1", title: "Project" },
    ]);

    await goTo("2026-10-20T18:00:00Z");
    await move("6B", "2026-10-20");
    await goToEndOf("1");
    await closeTerms({ className: "6B", school, subject: "math", termKeys: ["1"] });
    await share("6B", "1");
    const [shared, paper] = [await readOwn(), await readPaper("6B")];

    expect(shared.terms[0]?.subjects[0]).toMatchObject({
      parts: expect.arrayContaining([
        expect.objectContaining({ title: "Quiz", weight: 2 }),
        expect.objectContaining({ title: "Project", weight: 1 }),
      ]),
      value: 50,
    });

    // The class she left is still open, so its teacher goes on with it.
    const ofQuiz = { classSubjectId: subjectId("6A"), columnId: quiz };
    await ready(changeSchool(changeMarkColumn, { ...ofQuiz, title: "First quiz", weight: 9 }));

    await expect(changeSchool(removeMarkColumn, ofQuiz)).resolves.toMatchObject({
      reason: "termClosed",
    });

    // Her own mark there is closed, with the class's still open.
    await expect(
      changeSchool(saveMarks, {
        classSubjectId: subjectId("6A"),
        marks: [
          {
            columnId: quiz,
            enrollmentId: school.enrollmentId(ANA),
            typed: mark(100),
            was: mark(40),
          },
        ],
      }),
    ).resolves.toMatchObject({ reason: "termClosed" });

    // Whatever else could change under it, past every door.
    await school.within(async (db) => {
      await db
        .update(tables.markColumns)
        .set({ isRecovery: true })
        .where(eq(tables.markColumns.id, quiz));

      await db.delete(tables.marks).where(eq(tables.marks.columnId, project));

      await db.delete(tables.markColumns).where(eq(tables.markColumns.id, project));
    });

    await expect(readOwn()).resolves.toStrictEqual(shared);
    await expect(readPaper("6B")).resolves.toStrictEqual(paper);
  });

  it("closes for whoever came after the others' was, and changes only for them until then", async () => {
    const [quiz = ""] = await writeColumns(school, [
      { className: "6B", marks: [[DEE, 80]], subject: "math", termKey: "1", title: "Quiz" },
    ]);

    const ends = rules.terms[0]?.ends ?? "";
    await goToEndOf("1");
    const close = () => changeSchool(closeTerm, { classSubjectId: subjectId("6B"), termKey: "1" });
    await ready(close());
    await move("6B", ends);
    const { enrollmentId, terms } = await readAna("6B");

    expect(terms["1"]).toMatchObject({ isClosed: false });

    await writeColumns({ ...school, enrollmentId: () => enrollmentId }, [
      { className: "6B", marks: [[ANA, 90]], subject: "math", termKey: "1" },
    ]);

    await ready(close());

    await expect(close()).resolves.toMatchObject({ reason: "termClosed" });

    await expect(readAna("6B")).resolves.toMatchObject({
      terms: { 1: { isClosed: true, value: 90 } },
    });

    // Dee's was closed before the second column, so it isn't hers.
    const { students } = await ready(askSchool(seeGrades, { classSubjectId: subjectId("6B") }));
    const dee = students.find(({ personId }) => personId === school.personId(DEE));

    expect(dee?.cells[quiz]).toMatchObject({ value: 80 });
    expect(dee?.terms["1"]).toMatchObject({ value: 80 });
  });

  it("is shared for whoever came after the others saw theirs, at an hour of her own", async () => {
    await writeColumns(school, [
      { className: "6B", marks: [[DEE, 80]], subject: "math", termKey: "1" },
    ]);

    const asked = { classSubjectId: subjectId("6B"), termKey: "1" };
    await goToEndOf("1");
    await ready(changeSchool(closeTerm, asked));
    await share("6B", "1");
    await move("6B", rules.terms[0]?.ends ?? "");
    const { enrollmentId } = await readAna("6B");

    await writeColumns({ ...school, enrollmentId: () => enrollmentId }, [
      { className: "6B", marks: [[ANA, 90]], subject: "math", termKey: "1" },
    ]);

    await ready(changeSchool(closeTerm, asked));

    const read = async () => {
      const { nextSharing, terms } = await ready(
        askSchool(seeGrades, { classSubjectId: subjectId("6B") }),
      );

      return {
        expectedTime: nextSharing.studentSeesAt,
        term: terms.find(({ key }) => key === "1"),
      };
    };

    const readHours = () =>
      school.within((client) =>
        client.query.termResults.findMany({
          columns: { enrollmentId: true, studentSeesAt: true },
          where: asked,
        }),
      );

    const before = await readHours();
    const { expectedTime, term } = await read();

    expect(term).toMatchObject({ closedOn: expect.any(String), shown: null });

    await ready(changeSchool(shareTerm, { ...asked, expectedTime }));

    const after = await readHours();

    const hourOf = (rows: typeof after, id: string) =>
      rows.find((row) => row.enrollmentId === id)?.studentSeesAt ?? null;

    expect(hourOf(after, enrollmentId)).toStrictEqual(new Date(expectedTime));

    expect(hourOf(after, school.enrollmentId(DEE))).toStrictEqual(
      hourOf(before, school.enrollmentId(DEE)),
    );

    // Her family alone still has to hear of it.
    const owed = await school.within((client) =>
      client.query.schoolDues.findMany({
        where: {
          dueAt: { eq: new Date(Date.parse(expectedTime) + 2 * MS_PER_HOUR) },
          kind: "tellReport",
        },
      }),
    );

    expect(owed).toHaveLength(1);
    await expect(read()).resolves.toMatchObject({ term: { shown: { isOut: true } } });
  });

  it("changes to another grade or to none that counts, and works while the student is moved", async () => {
    const [quiz = "", test = ""] = await writeColumns(school, [
      {
        className: "6A",
        marks: [
          [ANA, 40],
          [BO, 80],
        ],
        subject: "math",
        termKey: "1",
      },
      {
        className: "6A",
        marks: [
          [ANA, 80],
          [BO, 80],
        ],
        subject: "math",
        termKey: "1",
      },
    ]);

    await goToEndOf("1");
    await closeTerms({ className: "6A", school, subject: "math", termKeys: ["1"] });
    const next = rules.terms[1]?.starts ?? "";

    // Somebody corrects one mark, somebody else another, and the office moves her, all at once.
    const answers = await Promise.all([
      correct({ columnId: quiz, typed: { is: "excused" }, was: 40 }),
      correct({ columnId: test, typed: mark(90), was: 80 }),
      changeSchool(moveStudent, {
        classId: school.classId("6B"),
        from: next,
        personId: school.personId(ANA),
      }),
    ]);

    expect(answers).toMatchObject(answers.map(() => ({ status: "ready" })));

    await goTo(`${next}T18:00:00Z`);

    await expect(readAna("6B")).resolves.toMatchObject({
      terms: { 1: { isClosed: true, value: 90 } },
    });
  });

  it("stays on the scale of the grade it was earned in", async () => {
    // Up to grade 6 this school marks from 0 to 10, and after it from 0 to 100.
    const base = rules.scales.find(({ kind }) => kind === "number");

    if (base?.kind !== "number") {
      throw new Error("Expected a scale of numbers");
    }

    const { bands: _bands, ...hundred } = { ...base, key: "0-100", max: 100, min: 0, pass: 70 };

    const scales: YearRules["scales"] = [
      { ...hundred, for: ["7"] },
      { ...hundred, for: undefined, key: "0-10", max: 10, pass: 6, step: 0.1 },
    ];

    await school.within((db) =>
      db
        .update(tables.schoolYears)
        .set({ rules: toJson({ ...rules, scales }) })
        .where(eq(tables.schoolYears.id, school.yearId))
        .returning()
        .then(foundRow),
    );

    const [quiz = ""] = await writeColumns(school, [
      {
        className: "6A",
        marks: [
          [ANA, 8],
          [BO, 6],
        ],
        subject: "math",
        termKey: "1",
      },
      {
        className: "7A",
        marks: SEVENTH_GRADERS.map((name) => [name, 80] as const),
        subject: "math",
        termKey: "1",
      },
    ]);

    await goToEndOf("1");
    await closeTerms({ className: "6A", school, subject: "math", termKeys: ["1"] });
    await closeTerms({ className: "7A", school, subject: "math", termKeys: ["1"] });
    const second = rules.terms[1]?.starts ?? "";
    await goTo(`${second}T18:00:00Z`);

    /** The report, her own page, the school's records and the year, all with what she got. */
    const expectEight = async (className: string) => {
      const seen = await readOwn();
      const [term] = seen.terms;
      const earnedIn = term?.subjects[0]?.gradeKey ?? "";

      expect(term?.subjects[0]?.value).toBe(8);
      expect(seen.paper.scales[earnedIn]).toMatchObject({ max: 10 });

      const ana = await readAna(className);

      expect(ana.terms["1"]).toMatchObject({ gradeKey: "6", isClosed: true, value: 8 });
      // 8 of 10 is never 8 of 100, so the year in grade 7 waits for what she gets there.
      expect(ana.year?.value ?? null).toBeNull();

      const records = await Array.fromAsync(
        readStudents({ asked: { personId: null, schoolId: school.schoolId }, language: "en" }),
      );

      const own = records.find(({ id }) => id === school.personId(ANA));
      const results = own?.years.flatMap((year) => year.results) ?? [];

      expect(results).toMatchObject([{ value: "8.0" }]);
    };

    await share("6A", "1");
    await move("7A", second);
    await expectEight("7A");

    // The same inside one class of both grades.
    const back = addIsoDays({ day: second, days: 7 });
    await goTo(`${back}T18:00:00Z`);
    await move("6A", back);
    const { enrollmentId } = await readAna("6A");
    const classId = school.classId("6A");
    await ready(changeSchool(changeClass, { classId, gradeKeys: ["6", "7"] }));
    await ready(changeSchool(changeStudentGrade, { enrollmentId, gradeKey: "7", was: "6" }));
    await expectEight("6A");

    // A correction adds up on its own scale too.
    await expect(
      correct({ columnId: quiz, enrollmentId, typed: mark(80), was: 8 }),
    ).resolves.toMatchObject({ reason: "notOnScale" });

    await ready(correct({ columnId: quiz, enrollmentId, typed: mark(9), was: 8 }));

    await expect(readAna("6A")).resolves.toMatchObject({ terms: { 1: { value: 9 } } });

    // The school's picture counts it in grade 6, beside the four of grade 7.
    const counted = await school.within(async (client) => {
      const [term] = (await readYear(client, school.yearId)).rules.terms;
      return term ? countMarks(client, { term, yearId: school.yearId }) : [];
    });

    expect(
      Object.fromEntries(
        Map.groupBy(counted, ({ gradeKey }) => gradeKey)
          .entries()
          .map(([grade, rows]) => [grade, new Set(rows.flatMap(({ people }) => people)).size]),
      ),
    ).toStrictEqual({ 6: 2, 7: 4 });

    // A mark in a term that's open would turn into another one, so that waits.
    await writeColumns({ ...school, enrollmentId: () => enrollmentId }, [
      { className: "6A", marks: [[ANA, 80]], subject: "math", termKey: "2" },
    ]);

    await expect(
      changeSchool(changeStudentGrade, { enrollmentId, gradeKey: "6", was: "7" }),
    ).resolves.toMatchObject({ reason: "otherScale" });
  });
});
