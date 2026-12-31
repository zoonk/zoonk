import { randomUUID } from "node:crypto";
import { foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toMathTeacher } from "../_test-utils/math-teacher";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool, signInWithSchoolSession } from "../_test-utils/sign-in";
import { type OneSchool, writeColumns } from "../_test-utils/term-marks";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { moveStudent } from "../people/enrollments";
import { FIRST_VERSION, type GivenQuestion } from "../work/assignment-content";
import { correctQuestion } from "../work/correct-question";
import { makeVersion } from "../work/make-version";
import { toJson } from "../work/to-json";
import { changeClosedMark, closeTerm, shareTerm, takeBackTerm } from "./close-term";
import { addMarkColumn, askForMissing } from "./columns";
import { saveMarks } from "./save-marks";
import { seeGrades } from "./see-grades";
import { seeSharedMarks } from "./shared-marks";

const AVA = ["Ava", "Moss"] as const;
const BEN = ["Ben", "Ito"] as const;
const NOAH = ["Noah", "Reyes"] as const;
const BLANK = { is: "blank" } as const;
const mark = (value: number) => ({ is: "mark", value }) as const;

function setNow(moment: string) {
  vi.setSystemTime(new Date(moment));
}

describe("a subject's marks", { timeout: 60_000 }, () => {
  let school: OneSchool;
  let teacher: Awaited<ReturnType<typeof userFixture>>;
  let classSubjectId: string;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // The last week of Oregon's first semester is in January.
    setNow("2026-10-01T18:00:00Z");
    teacher = await userFixture({ name: "Grace Lin" });

    school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [AVA, BEN], subjects: ["math"] },
        { grade: "6", name: "6B", students: [NOAH], subjects: ["math"] },
      ],
      families: [
        { children: [{ maySee: true, name: AVA }], name: ["Maya", "Moss"], relation: "mother" },
      ],
      place: "US-OR",
      staff: [toMathTeacher(teacher.email), { name: ["Nadia", "Yoon"], role: "counselor" }],
      timeZone: "America/Los_Angeles",
    });

    classSubjectId = school.subjectId("6A", "math");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const read = () => ready(askSchool(seeGrades, { classSubjectId }));

  const findStudent = async (name: readonly [string, string]) => {
    const { students } = await read();
    return students.find(({ personId }) => personId === school.personId(name));
  };

  const readTerm = async (name: readonly [string, string]) => {
    const student = await findStudent(name);
    return student?.terms["1"]?.value;
  };

  const readCell = async (name: readonly [string, string], columnId: string) => {
    const student = await findStudent(name);
    return student?.cells[columnId];
  };

  const place = (columnId: string, name: readonly [string, string]) => ({
    columnId,
    enrollmentId: school.enrollmentId(name),
  });

  it("keeps the mark somebody else wrote meanwhile, and says which it was", async () => {
    const [columnId = ""] = await writeColumns(school, [
      { className: "6A", marks: [[AVA, 80]], subject: "math", termKey: "1" },
    ]);

    // The principal has the page open with 80 while Grace makes it 85.
    await signInToSchool(teacher);

    await ready(
      changeSchool(saveMarks, {
        classSubjectId,
        marks: [{ ...place(columnId, AVA), typed: mark(85), was: mark(80) }],
      }),
    );

    const late = await ready(
      changeSchool(saveMarks, {
        classSubjectId,
        marks: [
          { ...place(columnId, AVA), typed: mark(70), was: mark(80) },
          { ...place(columnId, BEN), typed: mark(90), was: BLANK },
        ],
      }),
    );

    expect(late.changedMeanwhile).toStrictEqual([place(columnId, AVA)]);
    await expect(readTerm(AVA)).resolves.toBe(85);
    await expect(readTerm(BEN)).resolves.toBe(90);
  });

  it("closes only in its last week with nothing missing, and then takes someone above, a reason and a second step", async () => {
    const [columnId = ""] = await writeColumns(school, [
      { className: "6A", marks: [[AVA, 54]], subject: "math", termKey: "1", title: "Project" },
    ]);

    await signInToSchool(teacher);
    const close = () => changeSchool(closeTerm, { classSubjectId, termKey: "1" });

    await expect(close()).resolves.toStrictEqual({ reason: "notYet", status: "refused" });

    // Ben owes the project: it goes to his Today, and the blank is still no zero.
    const enrollmentIds = [school.enrollmentId(BEN)];
    await ready(changeSchool(askForMissing, { classSubjectId, columnId, enrollmentIds }));
    const ben = await findStudent(BEN);

    expect(ben?.cells[columnId]).toMatchObject({ isAsked: true, state: "missing", value: null });
    expect(ben?.terms["1"]).toMatchObject({ missing: 1, value: null });

    setNow("2027-01-20T18:00:00Z");
    await signInToSchool(teacher);

    await expect(close()).resolves.toStrictEqual({ reason: "missing", status: "refused" });

    await ready(
      changeSchool(saveMarks, {
        classSubjectId,
        marks: [{ ...place(columnId, BEN), typed: { is: "excused" }, was: BLANK }],
      }),
    );

    // The semester is over: the sheet is on the next one, which leads back to it until it's closed.
    setNow("2027-02-10T18:00:00Z");
    await signInToSchool(teacher);

    await expect(read()).resolves.toMatchObject({ shownTerm: "2", waitingTerm: "1" });

    // It's settled, so he isn't asked for it anymore, and nobody else ever was.
    await expect(school.within((db) => db.$count(tables.assignments))).resolves.toBe(0);

    await ready(close());

    await expect(read()).resolves.toMatchObject({ waitingTerm: null });

    const typed = { ...place(columnId, AVA), typed: mark(64), was: mark(54) };

    await expect(
      changeSchool(saveMarks, { classSubjectId, marks: [typed] }),
    ).resolves.toStrictEqual({ reason: "termClosed", status: "refused" });

    await expect(
      changeSchool(changeClosedMark, { classSubjectId, mark: typed, why: "Added up wrong" }),
    ).resolves.toStrictEqual({ status: "secondStepNeeded" });

    await expect(readTerm(AVA)).resolves.toBe(54);
  });

  it("shares at the calm hour, the student first and the family two hours later", async () => {
    await writeColumns(school, [
      {
        className: "6A",
        marks: [
          [AVA, 88],
          [BEN, 71],
        ],
        subject: "math",
        termKey: "1",
      },
    ]);

    setNow("2027-01-20T18:00:00Z");
    await signInToSchool(teacher);
    await ready(changeSchool(closeTerm, { classSubjectId, termKey: "1" }));
    const shared = { classSubjectId, termKey: "1" };
    const { nextSharing } = await read();

    expect(nextSharing.familySeesAt).toBe("2027-01-21T03:00:00.000Z");

    setNow(nextSharing.studentSeesAt);

    await expect(
      changeSchool(shareTerm, { ...shared, expectedTime: nextSharing.studentSeesAt }),
    ).resolves.toStrictEqual({ reason: "changedMeanwhile", status: "refused" });

    setNow("2027-01-20T18:00:00Z");
    await ready(changeSchool(shareTerm, { ...shared, expectedTime: nextSharing.studentSeesAt }));
    await ready(changeSchool(takeBackTerm, shared));
    const { studentSeesAt } = await ready(changeSchool(shareTerm, shared));

    // Five in the afternoon in Oregon.
    expect(studentSeesAt).toBe("2027-01-21T01:00:00.000Z");

    const personId = school.personId(AVA);

    const readAs = async (kind: "family" | "student") => {
      await signInWithSchoolSession(
        kind === "student"
          ? { personId, schoolId: school.schoolId }
          : {
              kind: "family",
              personId: school.personId(["Maya", "Moss"]),
              schoolId: school.schoolId,
            },
      );

      // Null until something of theirs was shared.
      const marks = await askSchool(seeSharedMarks, { personId });

      expect(marks.status).toBe("ready");

      return marks.status === "ready" ? (marks.data?.terms[0]?.subjects[0]?.value ?? null) : null;
    };

    const readIsOut = async () => {
      await signInToSchool(teacher);
      const { terms } = await ready(askSchool(seeGrades, { classSubjectId }));
      return terms[0]?.shown?.isOut;
    };

    await expect(readAs("student")).resolves.toBeNull();
    await expect(readIsOut()).resolves.toBe(false);

    setNow("2027-01-21T01:01:00Z");

    await expect(readAs("student")).resolves.toBe(88);
    await expect(readAs("family")).resolves.toBeNull();

    setNow("2027-01-21T03:01:00Z");

    await expect(readAs("family")).resolves.toBe(88);

    // Nobody can hold it back anymore, so the page stops offering it.
    await expect(readIsOut()).resolves.toBe(true);

    await expect(changeSchool(takeBackTerm, shared)).resolves.toStrictEqual({
      reason: "alreadySeen",
      status: "refused",
    });
  });

  it("goes with a student who changes class in the middle of a term", async () => {
    await writeColumns(school, [
      { className: "6A", marks: [[AVA, 70]], subject: "math", termKey: "1", title: "Quiz" },
    ]);

    const move = {
      classId: school.classId("6B"),
      from: "2026-10-05",
      personId: school.personId(AVA),
    };

    await ready(changeSchool(moveStudent, move));
    setNow("2026-10-12T18:00:00Z");
    const newSubjectId = school.subjectId("6B", "math");

    const { columnId } = await ready(
      changeSchool(addMarkColumn, {
        classSubjectId: newSubjectId,
        source: { is: "byHand" },
        termKey: "1",
        title: "Test",
        weight: 1,
      }),
    );

    const before = await ready(askSchool(seeGrades, { classSubjectId: newSubjectId }));
    const ava = before.students.find(({ personId }) => personId === move.personId);

    await ready(
      changeSchool(saveMarks, {
        classSubjectId: newSubjectId,
        marks: [{ columnId, enrollmentId: ava?.enrollmentId ?? "", typed: mark(90), was: BLANK }],
      }),
    );

    const after = await ready(askSchool(seeGrades, { classSubjectId: newSubjectId }));
    const moved = after.students.find(({ personId }) => personId === move.personId);

    // 70 in the old class and 90 in the new one.
    expect(moved?.terms["1"]).toMatchObject({
      fromBefore: [{ title: "Quiz" }],
      missing: 0,
      value: 80,
    });

    // The old class still shows her row, with what she had.
    await expect(findStudent(AVA)).resolves.toMatchObject({ hasLeft: true });
  });

  it("fills a test's column by itself, and follows a key that was wrong", async () => {
    const questions = [0, 1].map((right): GivenQuestion => ({
      citation: null,
      content: {
        context: null,
        fixedOrder: false,
        image: null,
        options: ["3 : 2", "2 : 3"].map((text, index) => ({
          isCorrect: index === right,
          misconception: null,
          reason: "Red comes first.",
          text,
        })),
        question: "What's the ratio of red to blue?",
        select: 1,
        visual: null,
      },
      format: "multipleChoice",
      id: randomUUID(),
      itemId: null,
      language: "en",
      picture: null,
      points: 1,
      set: null,
      skillId: null,
    }));

    const [first] = questions;
    const assignmentId = randomUUID();

    const versions = {
      [FIRST_VERSION]: makeVersion({ assignmentId, letter: FIRST_VERSION, questions }),
    };

    await school.within(async (db) => {
      const classId = school.classId("6A");
      const enrollmentId = school.enrollmentId(AVA);
      const personId = school.personId(AVA);

      await db
        .insert(tables.assignments)
        .values({
          classId,
          classSubjectId,
          content: toJson({ questions, versions }),
          givenById: school.personId(["Grace", "Lin"]),
          id: assignmentId,
          kind: "test",
          title: "Ratios test",
        });

      const work = foundRow(
        await db
          .insert(tables.works)
          .values({
            assignmentId,
            classId,
            enrollmentId,
            personId,
            state: "finished",
            variant: FIRST_VERSION,
          })
          .returning(),
      );

      await db
        .insert(tables.workAnswers)
        .values(
          questions.map(({ id }, index) => ({
            answer: {
              durationMs: null,
              given: { selectedIndex: 1 },
              picked: "2 : 3",
              score: null,
              teaches: false,
              usedHelp: false,
            },
            answeredAt: new Date(),
            assignmentId,
            personId,
            points: index,
            questionKey: id,
            submissionId: randomUUID(),
            verdict: index === 1 ? ("right" as const) : ("wrong" as const),
            via: "screen" as const,
            workId: work.id,
          })),
        );
    });

    await signInToSchool(teacher);

    const { columnId } = await ready(
      changeSchool(addMarkColumn, {
        classSubjectId,
        source: { assignmentId, is: "work" },
        termKey: "1",
        title: "Ratios test",
        weight: 1,
      }),
    );

    await expect(readCell(AVA, columnId)).resolves.toMatchObject({
      from: { outOf: 2, points: 1 },
      value: 50,
    });

    await school.within((db) =>
      correctQuestion({
        assignmentId,
        db,
        question: { ...first!, everyoneGetsPoints: true },
        timeZone: "America/Los_Angeles",
      }),
    );

    await expect(readCell(AVA, columnId)).resolves.toMatchObject({
      from: { outOf: 2, points: 2 },
      value: 100,
    });
  });
});
