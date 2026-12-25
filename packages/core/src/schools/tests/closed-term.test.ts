import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signInToSchool } from "../_test-utils/sign-in";
import { closeTerms, writeColumns, writeDays } from "../_test-utils/term-marks";
import {
  ANA,
  BO,
  CY,
  type TestSchool,
  makeTestSchool,
  ready,
  toOptions,
} from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { closeTerm, shareTerm } from "../marks/close-term";
import { addMarkColumn } from "../marks/columns";
import { closeClassYear, seePapers } from "../marks/papers";
import { saveMarks } from "../marks/save-marks";
import { seeGrades } from "../marks/see-grades";
import { seeOwnTest } from "../marks/see-own-test";
import { shareYear } from "../marks/share-year";
import { seeSharedMarks } from "../marks/shared-marks";
import { moveStudent } from "../people/enrollments";
import { readAssignmentContent } from "../work/assignment-content";
import { checkAnswer } from "../work/check-work";
import { readYear } from "../years/saved-year";
import { correctGivenQuestions } from "./correct-given-tests";
import { countLateTest } from "./count-late";
import { endTest } from "./end-test";
import { fixKey } from "./fix-key";
import { giveMoreTime, giveTest } from "./give-test";
import { rereadSheet, saveSheet } from "./save-sheet";
import { seeTest } from "./see-test";
import { shareTest } from "./share-test";
import { swapSheets } from "./swap-sheets";
import { answerTest, handInTest, startTest } from "./take-test";

type Name = typeof ANA;

const TERM = "1";
const TEST_DAY = "2026-09-15";
const WHY = "Read from the paper again";
/** Two terms close one after another, and then the year. */
const A_WHOLE_YEAR_MS = 60_000;

const NEEDS_SOMEONE = { reason: "someoneAbove", status: "refused" };
const NEEDS_WHY = { reason: "whyNeeded", status: "refused" };

/** The question somebody missed. */
async function findMissed(assignmentId: string): Promise<string> {
  const { questions } = await ready(askSchool(seeTest, { assignmentId }));
  return questions.find(({ of, right }) => right < of)?.id ?? "";
}

describe("a test in a term that's closed", { timeout: A_WHOLE_YEAR_MS }, () => {
  let school: TestSchool;
  let teacher: Awaited<ReturnType<typeof userFixture>>;
  let classSubjectId: string;

  beforeEach(async () => {
    forbidAi();
    teacher = await userFixture({ name: "Grace Lin" });

    school = await makeTestSchool({
      staff: [
        {
          email: teacher.email,
          name: ["Grace", "Lin"],
          place: { inClass: "6A", subject: "math" },
          role: "teacher",
        },
      ],
    });

    classSubjectId = school.subjectId("6A", "math");
    // Only the clock moves: what the database waits for goes on.
    vi.useFakeTimers({ now: new Date(`${TEST_DAY}T15:00:00Z`), toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const addColumn = async (assignmentId: string) => {
    const { columnId } = await ready(
      changeSchool(addMarkColumn, {
        classSubjectId,
        source: { assignmentId, is: "work" },
        termKey: TERM,
        title: "Things that roll",
        weight: 1,
      }),
    );

    return columnId;
  };

  /** What came in late, first seen beside the student and then put in the closed term. */
  const countLate = async (assignmentId: string, name: Name) => {
    const readLate = async () => {
      const { students } = await ready(askSchool(seeTest, { assignmentId }));
      return students.filter(({ cameAfter }) => cameAfter).map((student) => student.name.full);
    };

    const late = { assignmentId, enrollmentId: school.enrollmentId(name) };

    await expect(readLate()).resolves.toStrictEqual([name.join(" ")]);

    await signInToSchool(teacher);

    await expect(changeSchool(countLateTest, late)).resolves.toStrictEqual(NEEDS_SOMEONE);

    await school.signIn();

    await expect(changeSchool(countLateTest, late)).resolves.toStrictEqual(NEEDS_WHY);

    await school.signInAgain();
    await ready(changeSchool(countLateTest, { ...late, why: WHY }));

    await expect(readLate()).resolves.toStrictEqual([]);
  };

  /** The test fills a column of the first term, everyone has 70 in the second, and both are closed. */
  const closeYear = async (assignmentId: string, excused: readonly Name[] = []) => {
    const columnId = await addColumn(assignmentId);

    await writeColumns(school, [
      {
        className: "6A",
        marks: [ANA, BO, CY].map((name) => [name, 70] as const),
        subject: "math",
        termKey: "2",
      },
    ]);

    if (excused.length > 0) {
      await ready(
        changeSchool(saveMarks, {
          classSubjectId,
          marks: excused.map((name) => ({
            columnId,
            enrollmentId: school.enrollmentId(name),
            typed: { is: "excused" as const },
            was: { is: "blank" as const },
          })),
        }),
      );
    }

    const { rules } = await school.within((client) => readYear(client, school.yearId));
    vi.setSystemTime(new Date(`${rules.ends}T12:00:00Z`));

    await writeDays({
      className: "6A",
      days: 5,
      missed: [],
      rules,
      school,
      students: [ANA, BO, CY],
    });

    await school.signIn();
    await closeTerms({ className: "6A", school, subject: "math", termKeys: [TERM, "2"] });
    await ready(changeSchool(closeClassYear, { classId: school.classId("6A") }));
  };

  /** Ana missed one of three, Bo none, and nobody read a sheet of Cy's. */
  const giveOnPaper = async () => {
    const assignmentId = await school.give();
    await ready(changeSchool(saveSheet, await school.fill(assignmentId, ANA, { wrong: [0] })));
    await ready(changeSchool(saveSheet, await school.fill(assignmentId, BO)));
    await closeYear(assignmentId);
    return assignmentId;
  };

  const termOf = async (name: Name) => {
    const { students } = await ready(askSchool(seeGrades, { classSubjectId }));

    const student = students.find(({ enrollmentId }) => enrollmentId === school.enrollmentId(name));

    return student?.terms[TERM]?.value ?? null;
  };

  const outcomeOf = async (name: Name) => {
    const { facts } = await ready(askSchool(seePapers, { classId: school.classId("6A") }));

    return facts.students.find(({ enrollmentId }) => enrollmentId === school.enrollmentId(name))
      ?.outcome;
  };

  const seeOwn = (name: Name) =>
    school.asStudent(name, () =>
      ready(askSchool(seeSharedMarks, { personId: school.personId(name) })),
    );

  /** Her own page: what her first term came to, and the points of each test she was shown. */
  const readOwn = async () => {
    const { terms, tests } = await seeOwn(ANA);
    return { term: terms[0]?.subjects[0]?.value, tests: tests.map(({ points }) => points) };
  };

  const close = () => changeSchool(closeTerm, { classSubjectId, termKey: TERM });

  /** The tests the first term waits for, with who and why. */
  const readWaiting = async () => {
    const { terms } = await ready(askSchool(seeGrades, { classSubjectId }));

    return Object.fromEntries(
      (terms[0]?.openTests ?? []).map(({ assignmentId, students }) => [
        assignmentId,
        Object.fromEntries(students.map(({ is, name }) => [name, is])),
      ]),
    );
  };

  const readContent = async (assignmentId: string) => {
    const { content } = await school.within((client) =>
      client.query.assignments.findFirst({ where: { id: assignmentId } }).then(foundRow),
    );

    return readAssignmentContent({ content, kind: "test" });
  };

  it("takes someone above, a reason and a second step to correct a key, and then moves the term, the year and the report", async () => {
    const assignmentId = await giveOnPaper();

    for (const termKey of [TERM, "2"]) {
      // oxlint-disable-next-line no-await-in-loop -- One term after another.
      await ready(changeSchool(shareTerm, { classSubjectId, termKey }));
    }

    const { familySeesAt } = await ready(
      changeSchool(shareYear, { classId: school.classId("6A") }),
    );

    vi.setSystemTime(new Date(familySeesAt));

    await expect(termOf(ANA)).resolves.toBe(67);
    await expect(outcomeOf(ANA)).resolves.toBe("failed");

    // At her age somebody tells her first.
    await expect(seeOwn(ANA)).resolves.toMatchObject({
      isYearForTeacher: true,
      paper: { students: [{ outcome: null }] },
    });

    const fix = { assignmentId, questionId: await findMissed(assignmentId), right: null };

    await signInToSchool(teacher);

    await expect(changeSchool(fixKey, fix)).resolves.toStrictEqual(NEEDS_SOMEONE);

    await school.signIn();

    await expect(changeSchool(fixKey, fix)).resolves.toStrictEqual(NEEDS_WHY);

    await expect(changeSchool(fixKey, { ...fix, why: WHY })).resolves.toStrictEqual({
      status: "secondStepNeeded",
    });

    // None of it was saved: the test says what the term says.
    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 2 });

    await school.signInAgain();
    await ready(changeSchool(fixKey, { ...fix, why: WHY }));

    await expect(termOf(ANA)).resolves.toBe(100);
    await expect(termOf(BO)).resolves.toBe(100);
    await expect(outcomeOf(ANA)).resolves.toBe("passed");

    // The term she already had is right at once, and the year is shared again at the next calm hour.
    const now = await seeOwn(ANA);

    expect(now.terms.at(-1)?.subjects[0]).toMatchObject({ value: 100 });
    expect(now.paper.students[0]).toMatchObject({ outcome: null });

    vi.setSystemTime(new Date(new Date(familySeesAt).getTime() + 24 * 60 * 60_000));

    await expect(seeOwn(ANA)).resolves.toMatchObject({
      isYearForTeacher: false,
      paper: { students: [{ outcome: "passed" }] },
    });

    // Bo's year came out as it was, so his never went away.
    const kept = await school.within((client) =>
      client.query.termResults
        .findFirst({
          where: {
            classSubjectId: { isNull: true },
            enrollmentId: school.enrollmentId(BO),
            termKey: { isNull: true },
          },
        })
        .then(foundRow),
    );

    expect(kept.familySeesAt?.toISOString()).toBe(familySeesAt);
  });

  it("asks the same of a sheet that was somebody else's or read wrong", async () => {
    const assignmentId = await giveOnPaper();
    const questionId = await findMissed(assignmentId);
    // The right bubble of the question she missed, on her own version of the sheet.
    const { layouts, sheets } = await school.paperOf(assignmentId);
    const sheet = sheets.find(({ enrollmentId }) => enrollmentId === school.enrollmentId(ANA));
    const row = layouts[sheet?.variant ?? ""]?.find((one) => one.questionId === questionId);

    const swap = { assignmentId, fromId: school.enrollmentId(ANA), toId: school.enrollmentId(BO) };

    const reread = {
      assignmentId,
      choice: row?.right ?? null,
      enrollmentId: school.enrollmentId(ANA),
      questionId,
    };

    await signInToSchool(teacher);

    await expect(changeSchool(swapSheets, swap)).resolves.toStrictEqual(NEEDS_SOMEONE);
    await expect(changeSchool(rereadSheet, reread)).resolves.toStrictEqual(NEEDS_SOMEONE);

    await school.signInAgain();

    await expect(changeSchool(swapSheets, swap)).resolves.toStrictEqual(NEEDS_WHY);
    await expect(changeSchool(rereadSheet, reread)).resolves.toStrictEqual(NEEDS_WHY);

    await ready(changeSchool(swapSheets, { ...swap, why: WHY }));

    await expect(termOf(ANA)).resolves.toBe(100);
    await expect(termOf(BO)).resolves.toBe(67);
    await expect(outcomeOf(ANA)).resolves.toBe("passed");
    await expect(outcomeOf(BO)).resolves.toBe("failed");

    await ready(
      changeSchool(rereadSheet, { ...reread, enrollmentId: school.enrollmentId(BO), why: WHY }),
    );

    await expect(termOf(BO)).resolves.toBe(100);
  });

  it("changes nothing by itself when we find a key wrong, and tells the teacher whose mark would move", async () => {
    const assignmentId = await giveOnPaper();
    const questionId = await findMissed(assignmentId);

    const { questions: saved } = await readContent(assignmentId);
    const itemId = saved.find(({ id }) => id === questionId)?.itemId ?? "";
    const item = foundRow(await db.query.items.findFirst({ where: { id: itemId } }));
    const was = school.itemIds.indexOf(itemId);

    await db
      .update(tables.items)
      .set({ content: { ...(item.content as object), options: toOptions(was + 1) } })
      .where(eq(tables.items.id, itemId));

    await correctGivenQuestions(itemId);
    await signInToSchool(teacher);

    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 2 });
    await expect(termOf(ANA)).resolves.toBe(67);

    const { questions } = await ready(askSchool(seeTest, { assignmentId }));
    const found = questions.find(({ id }) => id === questionId)?.found;

    expect(found).toStrictEqual({ moves: ["Ana"], right: was + 1 });

    // Somebody above agrees with it.
    await school.signInAgain();

    await ready(
      changeSchool(fixKey, { assignmentId, questionId, right: found?.right ?? null, why: WHY }),
    );

    await expect(termOf(ANA)).resolves.toBe(100);

    const after = await ready(askSchool(seeTest, { assignmentId }));

    expect(after.questions.every((question) => question.found === null)).toBe(true);
  });

  it("keeps what comes in after the term closed out of it, more time included", async () => {
    const assignmentId = await school.draft([
      { kind: "way", way: "screens" },
      { kind: "minutes", minutes: 30 },
      { kind: "versions", versions: 1 },
    ]);

    await ready(
      changeSchool(giveTest, { assignmentId, when: { day: TEST_DAY, ends: null, starts: null } }),
    );

    /** Answers one of the questions right. */
    const answer = async (workId: string, place: number) => {
      const { questions, versions } = await readContent(assignmentId);
      const { choices = [], questionId = "" } = versions.A?.[place] ?? {};
      const question = questions.find(({ id }) => id === questionId);

      const right =
        question?.format === "multipleChoice"
          ? question.content.options.findIndex(({ isCorrect }) => isCorrect)
          : -1;

      return ready(
        changeSchool(answerTest, {
          answer: { selectedIndex: choices.indexOf(right) },
          at: new Date().toISOString(),
          durationMs: 5000,
          questionId,
          submissionId: randomUUID(),
          workId,
        }),
      );
    };

    const start = (name: Name) =>
      school.asStudent(name, async () => {
        const { workId } = await ready(changeSchool(startTest, { assignmentId }));
        await answer(workId, 0);
        return workId;
      });

    const workId = await start(ANA);
    await start(BO);
    await start(CY);
    await closeYear(assignmentId);

    await expect(termOf(ANA)).resolves.toBe(33);

    const more = { assignmentId, enrollmentId: school.enrollmentId(ANA), minutes: 10 };

    await ready(changeSchool(giveMoreTime, more));
    await school.asStudent(ANA, () => answer(workId, 1));

    // She never hands it in, and her time runs out.
    vi.setSystemTime(new Date(Date.now() + 60 * 60_000));
    await school.signIn();

    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 2 });
    await expect(termOf(ANA)).resolves.toBe(33);

    await countLate(assignmentId, ANA);

    await expect(termOf(ANA)).resolves.toBe(67);
    await expect(termOf(BO)).resolves.toBe(33);
  });

  it("counts a sheet read after the term closed over what was written in its place", async () => {
    const assignmentId = await school.give();
    await ready(changeSchool(saveSheet, await school.fill(assignmentId, ANA)));
    await ready(changeSchool(saveSheet, await school.fill(assignmentId, BO)));
    await closeYear(assignmentId, [CY]);
    vi.setSystemTime(new Date(Date.now() + 60_000));
    await ready(changeSchool(saveSheet, await school.fill(assignmentId, CY, { wrong: [1, 2] })));

    await expect(termOf(CY)).resolves.toBeNull();

    await countLate(assignmentId, CY);

    await expect(termOf(CY)).resolves.toBe(33);
    await expect(outcomeOf(CY)).resolves.toBe("failed");
  });

  it("is corrected in the class its student moved to, and stays theirs to look at", async () => {
    const assignmentId = await school.give();
    const sheet = await school.fill(assignmentId, ANA, { wrong: [0, 1] });
    await ready(changeSchool(saveSheet, sheet));
    await ready(changeSchool(saveSheet, await school.fill(assignmentId, BO)));
    await addColumn(assignmentId);
    await ready(changeSchool(shareTest, { assignmentId }));
    vi.setSystemTime(new Date("2026-10-05T15:00:00Z"));
    await school.signIn();

    await ready(
      changeSchool(moveStudent, {
        classId: school.classId("6B"),
        from: "2026-10-05",
        personId: school.personId(ANA),
      }),
    );

    const { rules } = await school.within((client) => readYear(client, school.yearId));
    vi.setSystemTime(new Date(`${rules.terms[0]?.ends}T18:00:00Z`));
    await school.signIn();
    const inB = { classSubjectId: school.subjectId("6B", "math"), termKey: TERM };
    await ready(changeSchool(closeTerm, inB));
    const { studentSeesAt } = await ready(changeSchool(shareTerm, inB));
    vi.setSystemTime(new Date(studentSeesAt));

    await expect(readOwn()).resolves.toStrictEqual({ term: 33, tests: [1] });

    await expect(
      school.asStudent(ANA, () =>
        askSchool(seeOwnTest, { assignmentId, personId: school.personId(ANA) }),
      ),
    ).resolves.toMatchObject({ data: { points: 1 }, status: "ready" });

    // The class that gave the test is still open, and hers is closed in the other one.
    const questionId = sheet.answers[0]?.questionId ?? "";
    const fix = { assignmentId, questionId, right: null };

    await expect(changeSchool(fixKey, fix)).resolves.toStrictEqual(NEEDS_WHY);

    await school.signInAgain();
    await ready(changeSchool(fixKey, { ...fix, why: WHY }));

    await expect(readOwn()).resolves.toStrictEqual({ term: 67, tests: [2] });
  });

  it("waits to close for whoever is still in a test, and for a page nobody read", async () => {
    const onScreens = await school.draft([
      { kind: "way", way: "screens" },
      { kind: "tries", tries: 2 },
    ]);

    await ready(
      changeSchool(giveTest, {
        assignmentId: onScreens,
        when: { day: TEST_DAY, ends: null, starts: null },
      }),
    );

    const onPaper = await school.give();
    await addColumn(onScreens);
    await addColumn(onPaper);

    const { rules } = await school.within((client) => readYear(client, school.yearId));

    await school.within((client) =>
      client
        .update(tables.assignments)
        .set({ dueAt: new Date(`${rules.ends}T00:00:00Z`) })
        .where(eq(tables.assignments.id, onScreens))
        .returning()
        .then(foundRow),
    );

    const start = (name: Name) =>
      school.asStudent(name, () => ready(changeSchool(startTest, { assignmentId: onScreens })));

    const { workId } = await start(ANA);
    await school.asStudent(ANA, () => ready(changeSchool(handInTest, { workId })));
    vi.setSystemTime(new Date(`${rules.terms[0]?.ends}T18:00:00Z`));
    await start(BO);

    for (const name of [ANA, BO, CY]) {
      // oxlint-disable-next-line no-await-in-loop -- One sheet after another.
      const sheet = await school.fill(onPaper, name);
      const answers = name === CY ? sheet.answers.slice(0, 1) : sheet.answers;
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await ready(changeSchool(saveSheet, { ...sheet, answers }));
    }

    await expect(close()).resolves.toMatchObject({ reason: "testOpen" });

    await expect(readWaiting()).resolves.toStrictEqual({
      [onPaper]: { Cy: "pageMissing" },
      [onScreens]: { Ana: "mayRetry", Bo: "going", Cy: "notTaken" },
    });

    await ready(changeSchool(endTest, { assignmentId: onScreens }));
    await ready(changeSchool(endTest, { assignmentId: onPaper }));
    vi.setSystemTime(new Date(Date.now() + 1000));

    await expect(readWaiting()).resolves.toStrictEqual({});

    await expect(school.scoreOf(onPaper, CY)).resolves.toMatchObject({ got: 1, of: 3 });

    // Cy never took the one on a screen, which is a mark that's missing and never a zero.
    await expect(close()).resolves.toMatchObject({ reason: "missing" });
  });

  it("asks for the same to put an answer that was read back among those waiting", async () => {
    const assignmentId = await school.draft([
      { kind: "way", way: "screens" },
      {
        kind: "own",
        question: { kind: "written", sample: "It has wheels.", text: "Why does a cart roll?" },
        skillId: null,
      },
    ]);

    await ready(
      changeSchool(giveTest, { assignmentId, when: { day: TEST_DAY, ends: null, starts: null } }),
    );

    const { questions } = await readContent(assignmentId);
    const written = questions.find(({ itemId }) => itemId === null);

    const workId = await school.asStudent(ANA, async () => {
      const started = await ready(changeSchool(startTest, { assignmentId }));

      await ready(
        changeSchool(answerTest, {
          answer: { text: "Because of its wheels." },
          at: new Date().toISOString(),
          durationMs: 5000,
          questionId: written?.id ?? "",
          submissionId: randomUUID(),
          workId: started.workId,
        }),
      );

      await ready(changeSchool(handInTest, { workId: started.workId }));
      return started.workId;
    });

    const { id: answerId } = await school.within((client) =>
      client.query.workAnswers.findFirst({ where: { workId } }).then(foundRow),
    );

    const check = (verdict: "right" | "waiting" | "wrong") =>
      changeSchool(checkAnswer, { answerId, verdict, words: "", workId });

    await ready(check("right"));
    await closeYear(assignmentId, [BO, CY]);
    await signInToSchool(teacher);

    await expect(check("waiting")).resolves.toStrictEqual(NEEDS_SOMEONE);
    await expect(check("wrong")).resolves.toStrictEqual(NEEDS_SOMEONE);

    // Whoever may change it changes it to something: a closed term never has a mark missing.
    await school.signIn();

    await expect(check("waiting")).resolves.toMatchObject({ reason: "missing" });
    await expect(check("wrong")).resolves.toStrictEqual(NEEDS_WHY);
    await expect(termOf(ANA)).resolves.toBe(25);
  });
});
