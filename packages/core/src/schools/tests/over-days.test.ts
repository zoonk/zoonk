import { randomUUID } from "node:crypto";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANA, BO, CY, type TestSchool, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { seeOwnResults } from "../ask/see-own-results";
import { seeClassLearning } from "../day/see-class-learning";
import { closeTerm } from "../marks/close-term";
import { addMarkColumn } from "../marks/columns";
import { seeGrades } from "../marks/see-grades";
import { seeResults } from "../results/see-results";
import { listMyWork } from "../student/list-my-work";
import { seeAssignment } from "../work/see-assignment";
import { seeClassWork } from "../work/see-class-work";
import { readYear } from "../years/saved-year";
import { endTest } from "./end-test";
import { giveMoreTime, giveTest } from "./give-test";
import { keepTestOpen } from "./keep-open";
import { seeTestToTake } from "./own-test";
import { seeStudentTest } from "./see-student-test";
import { seeTest } from "./see-test";
import { shareTest } from "./share-test";
import { answerTest, handInTest, startTest } from "./take-test";
import { type TestChange } from "./test-change";

const MONDAY = "2026-09-14";
const WEDNESDAY = "2026-09-16";
const FRIDAY = "2026-09-18";
const NEXT_MONDAY = "2026-09-21";

type Name = typeof ANA;

const see = (assignmentId: string) => ready(askSchool(seeTest, { assignmentId }));

describe("a test open over several days", () => {
  let school: TestSchool;

  const on = async (day: string, time = "15:00") => {
    vi.setSystemTime(new Date(`${day}T${time}:00.000Z`));
    await school.signIn();
  };

  const giveForTheWeek = async (changes: readonly TestChange[] = []) => {
    const assignmentId = await school.draft([{ kind: "way", way: "screens" }, ...changes]);

    await ready(
      changeSchool(giveTest, {
        assignmentId,
        when: { day: MONDAY, ends: null, lastDay: FRIDAY, starts: null },
      }),
    );

    return assignmentId;
  };

  const start = (assignmentId: string, name: Name) =>
    school.asStudent(name, () => ready(changeSchool(startTest, { assignmentId })));

  /** The same answer to every question, which is wrong in two of the three, and handed in. */
  const takeWrong = (assignmentId: string, name: Name) =>
    school.asStudent(name, async () => {
      const { workId } = await ready(changeSchool(startTest, { assignmentId }));
      const { open } = await ready(askSchool(seeTestToTake, { assignmentId }));

      for (const { options, questionId } of open?.questions ?? []) {
        // oxlint-disable-next-line no-await-in-loop -- One answer after another, as a student gives them.
        await ready(
          changeSchool(answerTest, {
            answer: { selectedIndex: options?.indexOf("a cart") ?? 0 },
            at: new Date().toISOString(),
            durationMs: 5000,
            questionId,
            submissionId: randomUUID(),
            workId,
          }),
        );
      }

      await ready(changeSchool(handInTest, { workId }));
    });

  beforeEach(async () => {
    forbidAi();
    vi.useFakeTimers({ now: new Date(`${MONDAY}T15:00:00.000Z`), toFake: ["Date"] });
    school = await makeTestSchool();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says who is done, and nothing of how they did until its last day ends", async () => {
    const assignmentId = await giveForTheWeek();
    const classSubjectId = school.subjectId("6A", "math");

    const { columnId } = await ready(
      changeSchool(addMarkColumn, {
        classSubjectId,
        source: { assignmentId, is: "work" },
        termKey: "1",
        title: "The week's test",
        weight: 1,
      }),
    );

    await takeWrong(assignmentId, ANA);
    await takeWrong(assignmentId, BO);

    const look = async () => {
      const { groups } = await ready(askSchool(seeClassLearning, { classSubjectId }));
      const { students } = await ready(askSchool(seeGrades, { classSubjectId }));
      const enrollmentId = school.enrollmentId(ANA);
      const sheet = await askSchool(seeStudentTest, { assignmentId, enrollmentId });
      const { keepsResults, lastDay, students: takers } = await see(assignmentId);
      const { students: given, stuck } = await ready(askSchool(seeAssignment, { assignmentId }));

      const answers = { measure: "answers", termKey: null } as const;
      const { parts } = await ready(askSchool(seeOwnResults, { ...answers, classSubjectId }));
      const results = await ready(askSchool(seeResults, { ...answers, schoolId: school.schoolId }));

      return {
        counted: { byClass: parts.length, bySchool: results?.cells.length ?? 0 },
        keepsResults,
        lastDay,
        mark: students.find((one) => one.enrollmentId === enrollmentId)?.cells[columnId]?.state,
        rows: sheet.status === "ready" ? (sheet.data?.rows.length ?? 0) : null,
        scores: takers.flatMap(({ score }) => score?.of ?? []),
        states: Object.fromEntries(takers.map(({ name, state }) => [name.short, state])),
        // The groups of their class's page, and the hardest questions of the work's own.
        stuck: [groups[0]?.personIds.length ?? 0, stuck.length],
        wrong: given.reduce((sum, { wrong }) => sum + wrong, 0),
      };
    };

    await on(WEDNESDAY);

    await expect(look()).resolves.toStrictEqual({
      counted: { byClass: 0, bySchool: 0 },
      keepsResults: true,
      lastDay: FRIDAY,
      mark: "notYet",
      rows: 0,
      scores: [],
      states: { Ana: "done", Bo: "done", Cy: "notYet" },
      stuck: [0, 0],
      wrong: 0,
    });

    await expect(changeSchool(shareTest, { assignmentId })).resolves.toMatchObject({
      reason: "notOver",
    });

    await on("2026-09-19");

    await expect(look()).resolves.toMatchObject({
      counted: { byClass: 1, bySchool: 1 },
      keepsResults: false,
      mark: "given",
      rows: 3,
      scores: [3, 3],
      stuck: [2, 2],
      wrong: 4,
    });

    await ready(changeSchool(shareTest, { assignmentId }));
  });

  it("keeps its term open until it closes, though everybody is done", async () => {
    const { rules } = await school.within((db) => readYear(db, school.yearId));
    const ends = rules.terms[0]?.ends ?? "";
    await on(ends);

    const assignmentId = await school.draft([{ kind: "way", way: "screens" }]);
    const lastDay = addIsoDays({ day: ends, days: 2 });

    await ready(
      changeSchool(giveTest, {
        assignmentId,
        when: { day: ends, ends: null, lastDay, starts: null },
      }),
    );

    const classSubjectId = school.subjectId("6A", "math");
    const source = { assignmentId, is: "work" } as const;

    await ready(
      changeSchool(addMarkColumn, {
        classSubjectId,
        source,
        termKey: "1",
        title: "The week's test",
        weight: 1,
      }),
    );

    for (const name of [ANA, BO, CY]) {
      // oxlint-disable-next-line no-await-in-loop -- One student after another on one clock.
      await takeWrong(assignmentId, name);
    }

    const close = () => changeSchool(closeTerm, { classSubjectId, termKey: "1" });

    await expect(close()).resolves.toMatchObject({ reason: "testOpen" });

    await ready(changeSchool(endTest, { assignmentId }));
    await ready(close());
  });

  it("lets a student take it on any of its days, and tells them which they are", async () => {
    const assignmentId = await giveForTheWeek();
    const mine = () => school.asStudent(CY, () => ready(askSchool(listMyWork, {})));
    const days = { dueOn: FRIDAY, opensOn: MONDAY };

    await on(FRIDAY);

    await expect(mine()).resolves.toMatchObject({
      work: [{ ...days, isDone: false, isOpen: true }],
    });

    await expect(
      ready(askSchool(seeClassWork, { classId: school.classId("6A") })),
    ).resolves.toMatchObject({ work: [days] });

    await start(assignmentId, CY);
    await on("2026-09-19");

    await expect(mine()).resolves.toMatchObject({ work: [{ isDone: true, isOpen: false }] });
  });

  it("gives more time to whoever is taking it today, and never to who ran out of it days ago", async () => {
    const assignmentId = await giveForTheWeek([{ kind: "minutes", minutes: 30 }]);
    await start(assignmentId, ANA);
    await on(WEDNESDAY);
    await start(assignmentId, BO);

    await expect(
      changeSchool(giveMoreTime, { assignmentId, enrollmentId: null, minutes: 10 }),
    ).resolves.toMatchObject({ data: { works: 1 } });

    const leftOf = (name: Name) =>
      school.asStudent(name, async () => {
        const { open, state } = await ready(askSchool(seeTestToTake, { assignmentId }));
        return { left: open?.leftMs ?? null, state };
      });

    await expect(leftOf(ANA)).resolves.toStrictEqual({ left: null, state: "done" });
    await expect(leftOf(BO)).resolves.toStrictEqual({ left: 40 * 60_000, state: "open" });
    // Its last day is where it was.
    await expect(see(assignmentId)).resolves.toMatchObject({ lastDay: FRIDAY });
  });

  it("stays open longer for whoever was away, until its results go out", async () => {
    const assignmentId = await giveForTheWeek([{ kind: "minutes", minutes: null }]);
    await start(assignmentId, ANA);
    await takeWrong(assignmentId, BO);
    await on("2026-09-19");

    await expect(see(assignmentId)).resolves.toMatchObject({ isOpen: false, keepsResults: false });

    await expect(
      changeSchool(keepTestOpen, { assignmentId, day: "2026-09-17", ends: null }),
    ).resolves.toMatchObject({ reason: "dayPassed" });

    await ready(changeSchool(keepTestOpen, { assignmentId, day: NEXT_MONDAY, ends: null }));

    await expect(see(assignmentId)).resolves.toMatchObject({
      isOpen: true,
      keepsResults: true,
      lastDay: NEXT_MONDAY,
      // Bo, Cy and Ana, by family name.
      students: [{ state: "done" }, { state: "notYet" }, { state: "started" }],
    });

    await on(NEXT_MONDAY);
    await start(assignmentId, CY);
    await ready(changeSchool(endTest, { assignmentId }));

    await expect(see(assignmentId)).resolves.toMatchObject({ isOpen: false, keepsResults: false });

    await ready(changeSchool(shareTest, { assignmentId }));

    await expect(
      changeSchool(keepTestOpen, { assignmentId, day: "2026-09-25", ends: null }),
    ).resolves.toMatchObject({ reason: "sharedAlready" });
  });

  it("is only for screens, since paper is handed out on its day", async () => {
    const assignmentId = await school.draft();

    await expect(
      changeSchool(giveTest, {
        assignmentId,
        when: { day: MONDAY, ends: null, lastDay: FRIDAY, starts: null },
      }),
    ).resolves.toMatchObject({ reason: "onlyOnScreens" });
  });
});
