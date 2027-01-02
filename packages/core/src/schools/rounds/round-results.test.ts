import { foundRow } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { MS_PER_HOUR, MS_PER_MINUTE } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { addAnswers } from "../_test-utils/add-answers";
import { answerFirst } from "../_test-utils/answer-first";
import { ANA, BO, ready } from "../_test-utils/test-school";
import { DURING, LAST_DAY, ROUND_DAY, type TownSchool, makeTown } from "../_test-utils/town";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { listToday } from "../day/list-today";
import { seeStudentLearning } from "../day/see-student";
import { addMarkColumn } from "../marks/columns";
import { seeGrades } from "../marks/see-grades";
import { changeTest, dropTest } from "../tests/draft-test";
import { fixKey } from "../tests/fix-key";
import { changeTestDay, giveMoreTime, giveTest } from "../tests/give-test";
import { keepTestOpen } from "../tests/keep-open";
import { listOwnTests } from "../tests/own-tests";
import { seeStudentTest } from "../tests/see-student-test";
import { seeTest } from "../tests/see-test";
import { shareTest } from "../tests/share-test";
import { handInTest } from "../tests/take-test";
import { tellOffice } from "../tests/tell-office";
import { readTestRules } from "../tests/test-rules";
import { openTown } from "../town/town-tasks";
import { keepRoundKey } from "./correct-round";
import { changeRoundTest, draftRound } from "./draft-round";
import { getRound } from "./get-round";
import { moveRound } from "./give-round";
import { listRoundCopies } from "./list-copies";
import { listRoundRooms } from "./list-rooms";
import { readProgress } from "./round-progress";
import { seeRound, seeRoundTest } from "./see-round";

const SIXTH = { grade: "6", name: "6A", students: [ANA, BO], subjects: ["math"] } as const;
const WHEN = { day: ROUND_DAY, ends: null, starts: null };

async function openOnPhone() {
  const answer = await openTown.run({}, { files: [] });
  return answer.status === "ready" ? answer.data : null;
}

describe("what a town's test shows, and to whom", () => {
  let town: Awaited<ReturnType<typeof makeTown>>;
  let school: TownSchool;
  let roundId: string;
  let assignmentId: string;

  beforeEach(async () => {
    forbidAi();
    freezeClock(DURING);
    town = await makeTown();
    school = await town.addSchool("Riverside", [SIXTH]);
    await town.signIn();
    roundId = await town.giveRoundTo(town.townId);
    await town.follow();
    assignmentId = (await school.copies())[0]?.id ?? "";
  });

  const giveOnScreens = async () => {
    await school.asTeacher();

    await ready(
      changeSchool(changeTest, { assignmentId, change: { kind: "way", way: "screens" } }),
    );

    await ready(changeSchool(giveTest, { assignmentId, when: WHEN }));
  };

  const sit = async (student: typeof ANA) => {
    await school.asStudent(student);
    const { workId } = await answerFirst(assignmentId);

    await ready(changeSchool(handInTest, { workId }));
  };

  it("shows a class's results to its teacher at once, and to nobody else before the last day ends", async () => {
    await giveOnScreens();
    await sit(ANA);
    const enrollmentId = school.enrollmentId(ANA);
    const classSubjectId = school.subjectId("6A", "math");
    const personId = school.personId(ANA);

    // One answer says nothing of what she knows, so she has another from before the test.
    await school.within(async (client) => {
      const said = foundRow(
        await client.query.workAnswers.findFirst({ where: { assignmentId, personId } }),
      );

      await addAnswers(client, {
        answers: "R",
        classId: school.classId("6A"),
        classSubjectId,
        enrollmentId,
        personId,
        skillId: said.skillId ?? "",
      });
    });

    const look = async () => {
      const { mayShare, students } = await ready(askSchool(seeTest, { assignmentId }));
      const sheet = await askSchool(seeStudentTest, { assignmentId, enrollmentId });
      const one = students.find((student) => student.enrollmentId === enrollmentId);

      return {
        hasSheet: sheet.status === "ready" && sheet.data !== null,
        mayShare,
        score: one?.score ?? null,
        state: one?.state,
      };
    };

    await school.asTeacher();

    await expect(look()).resolves.toMatchObject({
      hasSheet: true,
      mayShare: false,
      score: { of: 3 },
    });

    await expect(changeSchool(shareTest, { assignmentId })).resolves.toMatchObject({
      reason: "notOver",
    });

    await school.asPrincipal();

    await expect(look()).resolves.toStrictEqual({
      hasSheet: false,
      mayShare: false,
      score: null,
      state: "done",
    });

    // What the answers say a student knows is a result too.
    const listLearned = async () =>
      (await ready(askSchool(seeStudentLearning, { personId }))).subjects;

    await expect(listLearned()).resolves.toStrictEqual([]);

    // More people read a class's marks than teach it.
    await ready(
      changeSchool(addMarkColumn, {
        classSubjectId,
        source: { assignmentId, is: "work" },
        termKey: "1",
        title: "March test",
        weight: 1,
      }),
    );

    const listPoints = async () => {
      const { students } = await ready(askSchool(seeGrades, { classSubjectId }));
      return students.flatMap(({ cells }) => Object.values(cells).map(({ from }) => from));
    };

    await expect(listPoints()).resolves.toStrictEqual([null, null]);

    vi.setSystemTime(new Date("2026-09-19T15:00:00Z"));

    await expect(listPoints()).resolves.toContainEqual({ outOf: 3, points: expect.any(Number) });

    await expect(listLearned()).resolves.toMatchObject([
      { key: "math", skills: [{ level: expect.any(String) }] },
    ]);

    await expect(look()).resolves.toMatchObject({
      hasSheet: true,
      mayShare: true,
      score: { of: 3 },
    });
  });

  it("tells its office who started and finished, and nothing of how anyone did", async () => {
    await giveOnScreens();
    await town.signIn();

    const readNow = async () => ({
      copies: (await ready(askSchool(listRoundCopies, { roundId }))).copies,
      rooms: await ready(askSchool(listRoundRooms, { days: null, schoolId: town.townId })),
      round: await ready(askSchool(seeRound, { roundId })),
    });

    // While nobody took it, the office knows whom to ask.
    expect(readProgress(await readNow())).toMatchObject({
      done: 0,
      left: [
        { assignmentIds: [], name: "6A", schoolId: school.schoolId, teachers: ["Marina Duarte"] },
      ],
    });

    await sit(ANA);
    await town.signIn();
    const { copies, rooms, round } = await readNow();

    expect(copies).toStrictEqual([
      {
        assignmentId,
        classId: school.classId("6A"),
        isGiven: true,
        isIn: true,
        roundTestId: expect.any(String),
        saysWrong: [],
        schoolId: school.schoolId,
      },
    ]);

    expect(readProgress({ copies, rooms, round })).toStrictEqual({
      done: 1,
      hasStarted: true,
      left: [],
      notIn: [],
      of: 1,
      rows: [
        { assignmentIds: [], done: 1, given: 1, id: school.schoolId, name: "Riverside", of: 1 },
      ],
    });
  });

  it("waits on its teacher's Today until it's given, on one of its days", async () => {
    await school.asTeacher();
    const { roundTests } = await ready(askSchool(listToday, {}));

    expect(roundTests).toMatchObject([{ assignmentId, className: "6A", lastDay: LAST_DAY }]);

    for (const when of [null, { ...WHEN, day: "2026-09-19" }]) {
      // oxlint-disable-next-line no-await-in-loop -- One refusal after the other.
      await expect(changeSchool(giveTest, { assignmentId, when })).resolves.toMatchObject({
        reason: "outOfRound",
      });
    }

    await ready(changeSchool(giveTest, { assignmentId, when: WHEN }));

    expect((await ready(askSchool(listToday, {}))).roundTests).toStrictEqual([]);

    await expect(
      changeSchool(changeTestDay, { assignmentId, day: "2026-09-21" }),
    ).resolves.toMatchObject({ reason: "outOfRound" });
  });

  it("tells a town's office on its phone how far its tests are and which keys to look at, and nobody else", async () => {
    await giveOnScreens();
    await sit(ANA);
    await sit(BO);
    await school.asTeacher();
    const { questions } = await ready(askSchool(seeTest, { assignmentId }));
    const questionId = questions[0]?.id ?? "";
    await ready(changeSchool(tellOffice, { assignmentId, questionId, right: 0 }));

    await expect(openOnPhone()).resolves.toMatchObject({ keysToCheck: [], tests: [] });

    await town.signIn();

    await expect(openOnPhone()).resolves.toMatchObject({
      keysToCheck: [{ gradeName: { en: "Grade 6" }, roundId, subjectName: { en: "Mathematics" } }],
      tests: [{ done: 1, lastDay: LAST_DAY, of: 1, roundId, title: "March test" }],
    });

    vi.setSystemTime(new Date("2026-09-19T15:00:00Z"));

    await expect(openOnPhone()).resolves.toMatchObject({ keysToCheck: [], tests: [] });
  });

  it("never lets a class or a student go on past the last day, when its answers are out", async () => {
    await giveOnScreens();
    await school.asStudent(ANA);
    const { workId } = await answerFirst(assignmentId);
    const enrollmentId = school.enrollmentId(ANA);
    await school.asTeacher();

    const see = () => ready(askSchool(seeTest, { assignmentId }));
    const keepOpen = (day: string) => changeSchool(keepTestOpen, { assignmentId, day, ends: null });

    const giveTime = () => changeSchool(giveMoreTime, { assignmentId, enrollmentId, minutes: 60 });

    const endsAt = () =>
      school.within(async (db) => {
        const work = await db.query.works.findFirst({ where: { id: workId } });
        return work?.endsAt?.toISOString();
      });

    await expect(see()).resolves.toMatchObject({ mayGiveTime: true, mayKeepOpen: true });
    await expect(keepOpen("2026-09-19")).resolves.toMatchObject({ reason: "outOfRound" });

    await ready(keepOpen(LAST_DAY));

    // It's open for as long as it can be, so there's no later day to offer.
    await expect(see()).resolves.toMatchObject({ lastDay: LAST_DAY, mayKeepOpen: false });

    const { dueAt } = (await school.copies())[0] ?? {};
    vi.setSystemTime(new Date((dueAt?.getTime() ?? 0) - MS_PER_MINUTE));
    await ready(giveTime());

    await expect(endsAt()).resolves.toBe(dueAt?.toISOString());

    vi.setSystemTime(new Date((dueAt?.getTime() ?? 0) + MS_PER_MINUTE));

    await expect(see()).resolves.toMatchObject({ mayGiveTime: false, mayKeepOpen: false });
    await expect(giveTime()).resolves.toMatchObject({ reason: "outOfRound" });
  });

  it("keeps its questions from being changed, copied out or dropped, and its key with its office", async () => {
    await school.asTeacher();
    const { questions } = await ready(askSchool(seeTest, { assignmentId }));
    const questionId = questions[0]?.id ?? "";

    const refused = await Promise.all([
      changeSchool(changeTest, { assignmentId, change: { kind: "drop", questionId } }),
      changeSchool(changeTest, { assignmentId, change: { kind: "minutes", minutes: 5 } }),
      changeSchool(changeTest, { assignmentId, change: { kind: "title", title: "Mine" } }),
      changeSchool(dropTest, { assignmentId }),
    ]);

    expect(refused.map((one) => "reason" in one && one.reason)).toStrictEqual(
      Array.from({ length: 4 }, () => "officeKeeps"),
    );

    const enrollmentId = school.enrollmentId(ANA);
    const fit = { enrollmentId, isLarge: true, isShort: false, kind: "fit" as const };
    await ready(changeSchool(changeTest, { assignmentId, change: fit }));
    await ready(changeSchool(giveTest, { assignmentId, when: WHEN }));

    expect((await ready(askSchool(listOwnTests, {}))).tests).toStrictEqual([]);

    const wrong = { assignmentId, questionId, right: 2 };

    await expect(changeSchool(fixKey, wrong)).resolves.toMatchObject({ reason: "officeKeeps" });

    await ready(changeSchool(tellOffice, wrong));

    await town.signIn();
    const { copies } = await ready(askSchool(listRoundCopies, { roundId }));

    expect(copies[0]?.saysWrong).toMatchObject([{ questionId, right: 2 }]);

    // A school that left has nobody to tell.
    await school.leave();
    await school.asTeacher();
    await ready(changeSchool(fixKey, wrong));
  });

  it("lets its office answer a teacher whose key was right, and nobody's points move", async () => {
    await school.asTeacher();
    await ready(changeSchool(giveTest, { assignmentId, when: WHEN }));
    const { questions } = await ready(askSchool(seeTest, { assignmentId }));
    const questionId = questions[0]?.id ?? "";
    const tell = () => ready(changeSchool(tellOffice, { assignmentId, questionId, right: 2 }));
    await tell();
    const [before] = await school.copies();

    await town.signIn();
    const toCheck = async () => (await ready(getRound(roundId)))?.keysToCheck.length;

    await expect(toCheck()).resolves.toBe(1);

    const [test] = await town.testsOf(town.townId, roundId);
    await ready(changeSchool(keepRoundKey, { questionId, roundTestId: test?.id ?? "" }));

    await expect(toCheck()).resolves.toBe(0);

    await town.follow();
    const [copy] = await school.copies();

    expect(copy?.content).toStrictEqual(before?.content);
    expect(readTestRules(copy?.rules)).toMatchObject({ fixed: [], round: { saysWrong: [] } });

    // Said again later, it's looked at again.
    freezeClock(new Date(DURING.getTime() + MS_PER_HOUR));
    await school.asTeacher();
    await tell();
    await town.signIn();

    await expect(toCheck()).resolves.toBe(1);
  });

  it("stays its own office's: a town never makes one inside a school, and a school never opens the town's", async () => {
    const { schoolId } = school;

    await expect(changeSchool(draftRound, { schoolId, title: "Ours" })).resolves.toMatchObject({
      status: "notFound",
    });

    await school.asPrincipal();
    const mine = await ready(changeSchool(draftRound, { schoolId, title: "Ours" }));
    const [test] = await town.testsOf(town.townId, roundId);

    const theirs = await Promise.all([
      askSchool(seeRound, { roundId }),
      askSchool(seeRoundTest, { roundTestId: test?.id ?? "" }),
      changeSchool(moveRound, { lastDay: "2026-09-30", roundId }),
      changeSchool(changeRoundTest, {
        change: { kind: "minutes", minutes: 5 },
        roundTestId: test?.id ?? "",
      }),
    ]);

    expect(theirs.map(({ status }) => status)).toStrictEqual(
      Array.from({ length: 4 }, () => "notFound"),
    );

    await town.signIn();

    await expect(askSchool(seeRound, { roundId: mine.roundId })).resolves.toMatchObject({
      status: "notFound",
    });

    // A teacher makes tests for their own classes, never for everybody's.
    await school.asTeacher();

    await expect(changeSchool(draftRound, { schoolId, title: "Ours" })).resolves.toMatchObject({
      status: "notFound",
    });
  });

  it("starts from the one before, whose questions stay the same ones", async () => {
    const [before] = await town.testsOf(town.townId, roundId);

    const { roundId: nextId } = await ready(
      changeSchool(draftRound, { schoolId: town.townId, title: "June test" }),
    );

    const [test] = await town.testsOf(town.townId, nextId);
    const seen = await ready(askSchool(seeRoundTest, { roundTestId: test?.id ?? "" }));
    const { questions } = (before?.content ?? { questions: [] }) as { questions: { id: string }[] };

    expect(seen.questions.map(({ id }) => id)).toStrictEqual(questions.map(({ id }) => id));
    expect(seen.questions.every(({ isAgain }) => isAgain)).toBe(true);

    // Taken out and put back from the bank, it's still the same question.
    const [first] = seen.questions;

    const change = (made: object) =>
      ready(changeSchool(changeRoundTest, { change: made, roundTestId: seen.id } as never));

    await change({ kind: "drop", questionId: first?.id });
    await change({ itemId: first?.itemId, kind: "add" });

    const after = await ready(askSchool(seeRoundTest, { roundTestId: seen.id }));

    expect(after.questions.at(-1)).toMatchObject({ id: first?.id, isAgain: true });
  });
});
