import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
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
import { shareTerm } from "../marks/close-term";
import { addMarkColumn } from "../marks/columns";
import { closeClassYear, seePapers } from "../marks/papers";
import { saveMarks } from "../marks/save-marks";
import { seeGrades } from "../marks/see-grades";
import { shareYear } from "../marks/share-year";
import { seeSharedMarks } from "../marks/shared-marks";
import { readAssignmentContent } from "../work/assignment-content";
import { checkAnswer } from "../work/check-work";
import { readYear } from "../years/saved-year";
import { correctGivenQuestions } from "./correct-given-tests";
import { countTry, hasTriesToCount } from "./count-try";
import { fixKey } from "./fix-key";
import { giveMoreTime, giveTest } from "./give-test";
import { rereadSheet, saveSheet } from "./save-sheet";
import { seeTest } from "./see-test";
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

  /** The test fills a column of the first term, everyone has 70 in the second, and both are closed. */
  const closeYear = async (assignmentId: string, excused: readonly Name[] = []) => {
    const { columnId } = await ready(
      changeSchool(addMarkColumn, {
        classSubjectId,
        source: { assignmentId, is: "work" },
        termKey: TERM,
        title: "Things that roll",
        weight: 1,
      }),
    );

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

    const { rules } = await school.within((db) => readYear(db, school.yearId));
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

  const readContent = async (assignmentId: string) => {
    const { content } = await school.within((db) =>
      db.assignment.findUniqueOrThrow({ where: { id: assignmentId } }),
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
    const kept = await school.within((db) =>
      db.termResult.findFirstOrThrow({
        where: { classSubjectId: null, enrollmentId: school.enrollmentId(BO), termKey: null },
      }),
    );

    expect(kept.familySeesAt?.toISOString()).toBe(familySeesAt);
  });

  it("asks the same of a sheet that was somebody else's, read wrong or read late", async () => {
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

    const late = await school.fill(assignmentId, CY, { wrong: [1, 2] });

    await signInToSchool(teacher);

    await expect(changeSchool(swapSheets, swap)).resolves.toStrictEqual(NEEDS_SOMEONE);
    await expect(changeSchool(rereadSheet, reread)).resolves.toStrictEqual(NEEDS_SOMEONE);

    await school.signInAgain();

    await expect(changeSchool(swapSheets, swap)).resolves.toStrictEqual(NEEDS_WHY);
    await expect(changeSchool(rereadSheet, reread)).resolves.toStrictEqual(NEEDS_WHY);
    await expect(changeSchool(saveSheet, late)).resolves.toStrictEqual(NEEDS_WHY);
    await expect(termOf(CY)).resolves.toBeNull();

    await ready(changeSchool(swapSheets, { ...swap, why: WHY }));

    await expect(termOf(ANA)).resolves.toBe(100);
    await expect(termOf(BO)).resolves.toBe(67);
    await expect(outcomeOf(ANA)).resolves.toBe("passed");
    await expect(outcomeOf(BO)).resolves.toBe("failed");

    await ready(
      changeSchool(rereadSheet, { ...reread, enrollmentId: school.enrollmentId(BO), why: WHY }),
    );

    await expect(termOf(BO)).resolves.toBe(100);

    await ready(changeSchool(saveSheet, { ...late, why: WHY }));

    await expect(termOf(CY)).resolves.toBe(33);
    await expect(outcomeOf(CY)).resolves.toBe("failed");
  });

  it("changes nothing by itself when we find a key wrong, and tells the teacher whose mark would move", async () => {
    const assignmentId = await giveOnPaper();
    const questionId = await findMissed(assignmentId);

    const { questions: saved } = await readContent(assignmentId);
    const itemId = saved.find(({ id }) => id === questionId)?.itemId ?? "";
    const item = await prisma.item.findUniqueOrThrow({ where: { id: itemId } });
    const was = school.itemIds.indexOf(itemId);

    await prisma.item.update({
      data: { content: { ...(item.content as object), options: toOptions(was + 1) } },
      where: { id: itemId },
    });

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

  it("counts what a student did with more time once it's over, even when they never come back", async () => {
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

    await expect(changeSchool(giveMoreTime, more)).resolves.toStrictEqual(NEEDS_WHY);

    await school.signInAgain();
    await ready(changeSchool(giveMoreTime, { ...more, why: WHY }));
    await school.asStudent(ANA, () => answer(workId, 1));

    // Nothing says how it's going while she's at it, and she never hands it in.
    await expect(termOf(ANA)).resolves.toBe(33);

    vi.setSystemTime(new Date(Date.now() + 60 * 60_000));

    await expect(hasTriesToCount(new Date())).resolves.toBe(true);

    await countTry({ rowId: workId, schoolId: school.schoolId });
    await school.signIn();

    await expect(termOf(ANA)).resolves.toBe(67);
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
          durationMs: 5000,
          questionId: written?.id ?? "",
          submissionId: randomUUID(),
          workId: started.workId,
        }),
      );

      await ready(changeSchool(handInTest, { workId: started.workId }));
      return started.workId;
    });

    const { id: answerId } = await school.within((db) =>
      db.workAnswer.findFirstOrThrow({ where: { workId } }),
    );

    const check = (verdict: "right" | "waiting" | "wrong") =>
      changeSchool(checkAnswer, { answerId, verdict, words: "", workId });

    await ready(check("right"));
    await closeYear(assignmentId, [BO, CY]);
    await signInToSchool(teacher);

    await expect(check("waiting")).resolves.toStrictEqual(NEEDS_SOMEONE);
    await expect(check("wrong")).resolves.toStrictEqual(NEEDS_SOMEONE);
    await expect(termOf(ANA)).resolves.toBe(25);
  });
});
