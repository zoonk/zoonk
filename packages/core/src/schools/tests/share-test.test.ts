import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { RECORDING_WORDS, askAboutRecording } from "../_test-utils/ask-about-recording";
import { ANA, BO, type TestSchool, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { addMarkColumn } from "../marks/columns";
import { seeGrades } from "../marks/see-grades";
import { seeOwnTest } from "../marks/see-own-test";
import { seeSharedMarks } from "../marks/shared-marks";
import { fixKey } from "./fix-key";
import { giveTest } from "./give-test";
import { seeTestToTake } from "./own-test";
import { seeTest } from "./see-test";
import { shareTest, takeBackTest } from "./share-test";
import { answerTest, handInTest, startTest } from "./take-test";

const TEST_DAY = "2026-09-15";

describe("sharing what a test gave", () => {
  let school: TestSchool;

  beforeEach(async () => {
    forbidAi();
    school = await makeTestSchool();
    freezeClock(new Date(`${TEST_DAY}T15:00:00Z`));
  });

  /** Answers the first question, and hands it in or closes the lid for good. */
  const take = ({ assignmentId, handsIn }: { assignmentId: string; handsIn: boolean }) =>
    school.asStudent(handsIn ? BO : ANA, async () => {
      const { workId } = await ready(changeSchool(startTest, { assignmentId }));
      const { open } = await ready(askSchool(seeTestToTake, { assignmentId }));

      await ready(
        changeSchool(answerTest, {
          answer: { selectedIndex: 0 },
          at: new Date().toISOString(),
          durationMs: 5000,
          questionId: open?.questions[0]?.questionId ?? "",
          submissionId: randomUUID(),
          workId,
        }),
      );

      return handsIn && ready(changeSchool(handInTest, { workId }));
    });

  it("gives a student at the calm hour what the teacher's page and the marks say, closed lid or not", async () => {
    const assignmentId = await school.draft([{ kind: "way", way: "screens" }]);

    await ready(
      changeSchool(giveTest, { assignmentId, when: { day: TEST_DAY, ends: null, starts: null } }),
    );

    await take({ assignmentId, handsIn: false });
    await take({ assignmentId, handsIn: true });
    vi.setSystemTime(new Date("2026-09-16T15:00:00Z"));

    const [left, handedIn] = [
      await school.scoreOf(assignmentId, ANA),
      await school.scoreOf(assignmentId, BO),
    ];

    expect(left).toMatchObject({ of: 3, waiting: 0 });

    // Two of each student's three were left blank, and count for the class as they do on paper.
    const { questions } = await ready(askSchool(seeTest, { assignmentId }));

    expect(questions.map(({ of }) => of)).toStrictEqual([2, 2, 2]);

    const classSubjectId = school.subjectId("6A", "math");

    const { columnId } = await ready(
      changeSchool(addMarkColumn, {
        classSubjectId,
        source: { assignmentId, is: "work" },
        termKey: "1",
        title: "Things that roll",
        weight: 1,
      }),
    );

    const { students } = await ready(askSchool(seeGrades, { classSubjectId }));

    const markOf = (name: typeof ANA) =>
      students.find(({ enrollmentId }) => enrollmentId === school.enrollmentId(name))?.cells[
        columnId
      ]?.from;

    expect(markOf(ANA)).toStrictEqual({ outOf: 3, points: left?.got });
    expect(markOf(BO)).toStrictEqual({ outOf: 3, points: handedIn?.got });

    const see = (name: typeof ANA) =>
      school.asStudent(name, () =>
        askSchool(seeOwnTest, { assignmentId, personId: school.personId(name) }),
      );

    const { studentSeesAt } = await ready(changeSchool(shareTest, { assignmentId }));

    await expect(see(ANA)).resolves.toMatchObject({ data: null });

    vi.setSystemTime(new Date(studentSeesAt));

    await expect(see(ANA)).resolves.toMatchObject({ data: { outOf: 3, points: left?.got } });
    await expect(see(BO)).resolves.toMatchObject({ data: { outOf: 3, points: handedIn?.got } });

    // By what each question asks, too, which comes to the same points.
    const shared = await school.asStudent(ANA, () =>
      ready(askSchool(seeSharedMarks, { personId: school.personId(ANA) })),
    );

    expect(shared.tests).toMatchObject([
      { skills: [{ outOf: 3, points: left?.got, skill: { id: school.skillId } }] },
    ]);

    await expect(changeSchool(takeBackTest, { assignmentId })).resolves.toMatchObject({
      reason: "alreadySeen",
    });
  });

  it("keeps the right answers until a student's last try, and says who was right and who was given the point", async () => {
    const assignmentId = await school.draft([
      { kind: "way", way: "screens" },
      { kind: "tries", tries: 2 },
    ]);

    await ready(
      changeSchool(giveTest, {
        assignmentId,
        when: { day: "2026-09-18", ends: null, starts: null },
      }),
    );

    vi.setSystemTime(new Date("2026-09-18T15:00:00Z"));
    await school.signIn();
    await take({ assignmentId, handsIn: true });

    const { questions } = await ready(askSchool(seeTest, { assignmentId }));
    const [first] = questions;
    const picked = first?.choices.findIndex(({ count }) => count > 0) ?? 0;
    const right = [0, 1, 2, 3].find((place) => place !== picked) ?? 0;

    // The key was wrong, and what Bo picked is wrong by the new one too.
    await ready(changeSchool(fixKey, { assignmentId, questionId: first?.id ?? "", right }));
    const { studentSeesAt } = await ready(changeSchool(shareTest, { assignmentId }));

    // The hour comes while the test is still open for another try.
    await school.within((db) =>
      db
        .update(tables.assignments)
        .set({ dueAt: new Date(new Date(studentSeesAt).getTime() + 3_600_000) })
        .where(eq(tables.assignments.id, assignmentId))
        .returning()
        .then(foundRow),
    );

    await school.within((db) => askAboutRecording({ assignmentId, db }));
    vi.setSystemTime(new Date(studentSeesAt));

    const see = () =>
      school.asStudent(BO, () =>
        ready(askSchool(seeOwnTest, { assignmentId, personId: school.personId(BO) })),
      );

    const early = await see();

    expect(early).toMatchObject({ mayTryAgain: true, outOf: 3, questions: [] });

    vi.setSystemTime(new Date(new Date(studentSeesAt).getTime() + 3_700_000));
    const { points, questions: shown } = await see();

    expect(points).toBe(early.points);

    expect(shown[0]).toMatchObject({
      asked: { set: { listening: { transcript: RECORDING_WORDS } } },
      everyoneGot: true,
      points: 1,
      right: first?.choices[right]?.text,
      went: "wrong",
      yours: first?.choices[picked]?.text,
    });
  });

  it("never makes a mark or a result of the year's first test", async () => {
    const assignmentId = await school.give([], true);
    const classSubjectId = school.subjectId("6A", "math");

    await expect(changeSchool(shareTest, { assignmentId })).resolves.toMatchObject({
      reason: "notShared",
    });

    await expect(
      changeSchool(addMarkColumn, {
        classSubjectId,
        source: { assignmentId, is: "work" },
        termKey: "1",
        title: "What they know",
        weight: 1,
      }),
    ).resolves.toMatchObject({ reason: "notFound" });

    const { couldCount } = await ready(askSchool(seeGrades, { classSubjectId }));

    expect(couldCount).toStrictEqual([]);
  });
});
