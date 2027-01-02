import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { eq, sql, tables } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { asAnotherRequest } from "@zoonk/testing/one-connection-per-transaction";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { ANA, BO, CY, DEE, putRightInBank, ready } from "../_test-utils/test-school";
import { DURING, LAST_DAY, ROUND_DAY, type TownSchool, makeTown } from "../_test-utils/town";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { addClassSubject, changeClass } from "../classes/change-class";
import { makeClass } from "../classes/make-class";
import { hurrySchoolWorks } from "../due/school-due";
import { getTestRoom } from "../room/get-room";
import { saveRoom } from "../room/save-room";
import { listMyWork } from "../student/list-my-work";
import { changeTest } from "../tests/draft-test";
import { giveTest } from "../tests/give-test";
import { seeTestToTake } from "../tests/own-test";
import { seeTest } from "../tests/see-test";
import { handInTest, startTest } from "../tests/take-test";
import { readTestRules } from "../tests/test-rules";
import { fixRoundKey } from "./correct-round";
import { draftRound } from "./draft-round";
import { followRound } from "./follow-round";
import { giveRound, moveRound, takeBackRound } from "./give-round";
import { seeTestsLeft } from "./see-tests-left";

type Town = Awaited<ReturnType<typeof makeTown>>;

const SIXTH = { grade: "6", name: "6A", students: [ANA, BO], subjects: ["math"] } as const;
const OTHER = { grade: "6", name: "6B", students: [CY], subjects: ["math"] } as const;
const SEVENTH = { grade: "7", name: "7A", students: [DEE], subjects: ["math"] } as const;
/** Time enough for a run to read a round and wait for its turn. */
const READ_MS = 400;
const WHEN = { day: ROUND_DAY, ends: null, starts: null };

/** Every class's copy, as "class and grade". */
const namesOf = async (school: TownSchool) =>
  (await school.copies()).map(({ className, gradeKey }) => `${className} ${gradeKey}`).toSorted();

/** Its teacher picks screens, or cards, today. */
async function giveCopy(
  school: TownSchool,
  className = "6A",
  way: "cards" | "screens" = "screens",
) {
  const copy = (await school.copies()).find((one) => one.className === className);
  const assignmentId = copy?.id ?? "";

  await school.within((db) =>
    db
      .update(tables.assignments)
      .set({ rules: { ...readTestRules(copy?.rules), way } })
      .where(eq(tables.assignments.id, assignmentId)),
  );

  await school.asPrincipal();
  await ready(changeSchool(giveTest, { assignmentId, when: WHEN }));
  return assignmentId;
}

async function sit(school: TownSchool, student: typeof ANA, assignmentId: string) {
  await school.asStudent(student);
  const { workId } = await ready(changeSchool(startTest, { assignmentId }));
  await ready(changeSchool(handInTest, { workId }));
}

type Copy = Awaited<ReturnType<TownSchool["copies"]>>[number];

/** Whether a class's copy has the fourth choice of its first question right now, and who said so. */
function readFirstKey({ content, roundRevision, rules }: Copy) {
  const { questions } = content as {
    questions: { content: { options: { isCorrect: boolean }[] }; everyoneGetsPoints?: true }[];
  };

  return {
    everyoneGetsPoints: questions[0]?.everyoneGetsPoints,
    fixed: readTestRules(rules).fixed.map(({ by, questionId }) => ({ by, questionId })),
    right: questions[0]?.content.options.findIndex(({ isCorrect }) => isCorrect),
    roundRevision,
  };
}

async function lastDays(one: TownSchool) {
  const copies = await one.copies();
  return copies.map(({ rules }) => readTestRules(rules).window?.lastDay);
}

describe("a test many classes take", () => {
  let town: Town;
  let school: TownSchool;

  beforeEach(async () => {
    forbidAi();
    freezeClock(DURING);
    town = await makeTown();
    school = await town.addSchool("Riverside", [SIXTH, OTHER, SEVENTH]);
    await town.signIn();
  });

  it("reaches each class of its grades once, however often or how many at once it's given and followed", async () => {
    const roundId = await town.giveRoundTo(town.townId);
    const again = await changeSchool(giveRound, { roundId });

    expect(again).toMatchObject({ reason: "given", status: "refused" });

    await town.follow();

    const both = { now: new Date(), rowId: roundId, schoolId: school.schoolId };
    await Promise.all([followRound(both), followRound(both), followRound(both)]);

    await expect(namesOf(school)).resolves.toStrictEqual(["6A 6", "6B 6"]);
  });

  it("says which classes still have to take it, once half of its days are gone", async () => {
    await town.giveRoundTo(town.townId);
    await town.follow();
    await sit(school, ANA, await giveCopy(school));

    const see = async () => {
      await school.asPrincipal();
      return ready(askSchool(seeTestsLeft, { schoolId: school.schoolId }));
    };

    await expect(see()).resolves.toMatchObject({ tests: [] });

    vi.setSystemTime(new Date(`${LAST_DAY}T15:00:00Z`));

    await expect(see()).resolves.toMatchObject({
      tests: [{ classes: [{ name: "6B" }], done: 1, lastDay: LAST_DAY, of: 2 }],
    });
  });

  it("gives only one of two people who press at the same moment", async () => {
    const { roundId } = await ready(
      changeSchool(draftRound, { schoolId: town.townId, title: "March test" }),
    );

    const twice = await Promise.all([
      changeSchool(draftRound, { schoolId: town.townId, title: "March test" }),
      changeSchool(draftRound, { schoolId: town.townId, title: "Another" }),
    ]);

    expect(twice.map((one) => one.status === "ready" && one.data.roundId)).toStrictEqual([
      roundId,
      roundId,
    ]);
  });

  it("reaches a class that's new on the last day, one with a new subject, and lets go of one whose grade changed", async () => {
    await town.giveRoundTo(town.townId, ["6", "7"]);
    await town.follow();

    vi.setSystemTime(new Date(`${LAST_DAY}T15:00:00Z`));
    await school.asPrincipal();
    const { schoolId } = school;

    const { classId } = await ready(
      changeSchool(makeClass, { gradeKeys: ["6"], name: "6C", schoolId, subjectKeys: ["science"] }),
    );

    await town.follow();

    await expect(namesOf(school)).resolves.toStrictEqual(["6A 6", "6B 6", "7A 7"]);

    await ready(changeSchool(addClassSubject, { classId, subjectKey: "math" }));

    // Nobody is in the sixth grade of a class that has nobody.
    await school.within((db) =>
      db.delete(tables.enrollments).where(eq(tables.enrollments.classId, school.classId("6B"))),
    );

    await ready(changeSchool(changeClass, { classId: school.classId("6B"), gradeKeys: ["7"] }));
    await town.follow();

    await expect(namesOf(school)).resolves.toStrictEqual(["6A 6", "6B 7", "6C 6", "7A 7"]);
  });

  it("gives a class of two grades a test for each, and a student only ever their own", async () => {
    await school.within((db) =>
      db
        .update(tables.schoolClasses)
        .set({ gradeKeys: ["6", "7"] })
        .where(eq(tables.schoolClasses.id, school.classId("6A"))),
    );

    await school.within((db) =>
      db
        .update(tables.enrollments)
        .set({ gradeKey: "7" })
        .where(eq(tables.enrollments.id, school.enrollmentId(BO))),
    );

    await town.giveRoundTo(town.townId, ["6", "7"]);
    await town.follow();

    await expect(namesOf(school)).resolves.toStrictEqual(["6A 6", "6A 7", "6B 6", "7A 7"]);

    const copies = (await school.copies()).filter(({ className }) => className === "6A");
    const idOf = (grade: string) => copies.find(({ gradeKey }) => gradeKey === grade)?.id ?? "";
    await school.asPrincipal();

    for (const { id: assignmentId } of copies) {
      // oxlint-disable-next-line no-await-in-loop -- One after another, as a teacher gives them.
      await ready(changeSchool(giveTest, { assignmentId, when: WHEN }));
    }

    const seen = await ready(askSchool(seeTest, { assignmentId: idOf("7") }));

    expect(seen.students.map(({ personId }) => personId)).toStrictEqual([school.personId(BO)]);

    await school.asStudent(BO);
    const mine = await ready(askSchool(listMyWork, {}));

    expect(mine.work.map(({ id }) => id)).toStrictEqual([idOf("7")]);

    await expect(askSchool(seeTestToTake, { assignmentId: idOf("6") })).resolves.toMatchObject({
      status: "notFound",
    });
  });

  it("asks with cards only the students of the grade it's for, and keeps nobody else's answer", async () => {
    await school.within(async (db) => {
      await db
        .update(tables.schoolClasses)
        .set({ gradeKeys: ["6", "7"] })
        .where(eq(tables.schoolClasses.id, school.classId("6A")));

      await db
        .update(tables.enrollments)
        .set({ gradeKey: "7" })
        .where(eq(tables.enrollments.id, school.enrollmentId(BO)));
    });

    await town.giveRoundTo(town.townId);
    await town.follow();
    const assignmentId = await giveCopy(school, "6A", "cards");

    const room = await ready(getTestRoom(assignmentId));

    expect(room?.students.map(({ personId }) => personId)).toStrictEqual([school.personId(ANA)]);

    const [first] = room?.set?.questions ?? [];

    await ready(
      changeSchool(saveRoom, {
        asked: [
          {
            answers: [ANA, BO].map((name) => ({
              at: new Date().toISOString(),
              choice: first?.right ?? 0,
              enrollmentId: school.enrollmentId(name),
              id: randomUUID(),
              via: "tap" as const,
            })),
            hands: null,
            questionId: first?.id ?? "",
          },
        ],
        by: room?.seenBy ?? "",
        classSubjectId: room?.classSubjectId ?? "",
        day: ROUND_DAY,
        roomId: randomUUID(),
        sealed: room?.set?.sealed ?? "",
        teams: [],
      }),
    );

    const answered = await school.within((db) =>
      db.query.workAnswers.findMany({ where: { assignmentId } }),
    );

    expect(answered.map(({ personId }) => personId)).toStrictEqual([school.personId(ANA)]);
  });

  it("puts a key right in classes that sat it, that didn't yet, and that were getting theirs at that moment", async () => {
    const roundId = await town.giveRoundTo(town.townId);
    await town.follow();
    const sat = await giveCopy(school);
    await sit(school, ANA, sat);

    const [test] = await town.testsOf(town.townId, roundId);
    const { questions } = (test?.content ?? { questions: [] }) as { questions: { id: string }[] };
    const [{ id: questionId } = { id: "" }] = questions;

    // One more school, whose copies are made from what the office said before.
    const late = await town.addSchool("Hilltop", [SIXTH]);
    await town.signIn();

    await Promise.all([
      followRound({ now: new Date(), rowId: roundId, schoolId: late.schoolId }),
      changeSchool(fixRoundKey, { questionId, right: 3, roundTestId: test?.id ?? "" }),
    ]);

    await town.follow();
    const all = [...(await school.copies()), ...(await late.copies())];

    const right = {
      everyoneGetsPoints: true,
      fixed: [{ by: "office", questionId }],
      right: 3,
      roundRevision: 2,
    };

    expect(all.map((copy) => readFirstKey(copy))).toStrictEqual([right, right, right]);
  });

  it("has a key put right in its office's own test once it's right in the bank, and then in each class", async () => {
    const roundId = await town.giveRoundTo(town.townId);
    await town.follow();
    const [test] = await town.testsOf(town.townId, roundId);

    const { questions } = (test?.content ?? { questions: [] }) as {
      questions: { id: string; itemId: string }[];
    };

    const [{ id: questionId, itemId } = { id: "", itemId: "" }] = questions;
    await putRightInBank({ itemId, right: 3 });
    await town.follow();

    const copies = await school.copies();

    const right = {
      everyoneGetsPoints: true,
      fixed: [{ by: "zoonk", questionId }],
      right: 3,
      roundRevision: 2,
    };

    expect(copies.map((copy) => readFirstKey(copy))).toStrictEqual([right, right]);
  });

  it("stays owed when its office changes after a school read it and before the school is matched", async () => {
    const roundId = await town.giveRoundTo(town.townId);
    await town.follow();
    const now = new Date();
    const { schoolId } = school;

    // The school's turn waits for this one, with the round already read.
    const slower = await school.within(async (db) => {
      await db.execute(sql`SELECT id FROM school_dues WHERE kind = 'followRound' FOR UPDATE`);
      const run = asAnotherRequest(() => followRound({ now, rowId: roundId, schoolId }));
      await setTimeout(READ_MS);
      await hurrySchoolWorks(db, { dueAt: now, kind: "followRound", rowIds: [roundId] });
      return { run };
    });

    await slower?.run;

    await expect(town.owedOf(roundId)).resolves.toContainEqual({ dueAt: now, schoolId });
  });

  it("never puts back what a slower run knew before", async () => {
    const roundId = await town.giveRoundTo(town.townId);
    await town.follow();
    await ready(changeSchool(moveRound, { lastDay: "2026-09-25", roundId }));
    await town.follow();

    await school.within((db) =>
      db
        .update(tables.assignments)
        .set({ roundRevision: 9 })
        .where(eq(tables.assignments.kind, "test")),
    );

    await ready(changeSchool(moveRound, { lastDay: LAST_DAY, roundId }));
    await town.follow();
    const days = (await school.copies()).map(({ rules }) => readTestRules(rules).window?.lastDay);

    expect(days).toStrictEqual(["2026-09-25", "2026-09-25"]);
  });

  it("reaches a school that joins within a day, and leaves what a school that left has alone", async () => {
    const roundId = await town.giveRoundTo(town.townId);
    await town.follow();
    await giveCopy(school);

    const joined = await town.addSchool("Hilltop", [SIXTH]);
    await town.follow(new Date(DURING.getTime() + 25 * 60 * 60 * 1000));

    await expect(namesOf(joined)).resolves.toStrictEqual(["6A 6"]);

    await school.leave();
    await town.signIn();
    await ready(changeSchool(moveRound, { lastDay: "2026-09-25", roundId }));
    await town.follow();

    await expect(lastDays(school)).resolves.toStrictEqual([LAST_DAY, LAST_DAY]);
    await expect(lastDays(joined)).resolves.toStrictEqual(["2026-09-25"]);

    // Nothing new reaches it either.
    await school.asPrincipal();
    const { schoolId } = school;
    await ready(changeSchool(makeClass, { gradeKeys: ["6"], name: "6C", schoolId }));
    await town.follow();

    await expect(namesOf(school)).resolves.toStrictEqual(["6A 6", "6B 6"]);
  });

  it("asks a student who changed class once", async () => {
    await town.giveRoundTo(town.townId);
    await town.follow();
    await sit(school, ANA, await giveCopy(school));
    const other = await giveCopy(school, "6B");

    await school.within(async (db) => {
      const id = school.enrollmentId(ANA);

      await db
        .update(tables.enrollments)
        .set({ endsOn: new Date("2026-09-14"), whyEnded: "moved" })
        .where(eq(tables.enrollments.id, id));

      await db
        .insert(tables.enrollments)
        .values({
          classId: school.classId("6B"),
          gradeKey: "6",
          id: randomUUID(),
          personId: school.personId(ANA),
          startsOn: new Date(ROUND_DAY),
        });
    });

    await school.asStudent(ANA);

    expect((await ready(askSchool(listMyWork, {}))).work).toStrictEqual([]);

    await expect(changeSchool(startTest, { assignmentId: other })).resolves.toMatchObject({
      reason: "notForYou",
    });

    await school.asPrincipal();
    const { students } = await ready(askSchool(seeTest, { assignmentId: other }));

    expect(students.map(({ personId }) => personId)).toStrictEqual([school.personId(CY)]);
  });

  it("moves its last day for a class that has it, and gives a day that's now outside back to its teacher", async () => {
    const roundId = await town.giveRoundTo(town.townId);
    await town.follow();
    const [first, second] = await school.copies();
    await school.asPrincipal();

    await ready(changeSchool(giveTest, { assignmentId: first?.id ?? "", when: WHEN }));

    await ready(
      changeSchool(giveTest, { assignmentId: second?.id ?? "", when: { ...WHEN, day: LAST_DAY } }),
    );

    await town.signIn();
    await ready(changeSchool(moveRound, { lastDay: "2026-09-16", roundId }));
    await town.follow();

    const after = await school.copies();

    expect(after.map(({ givenById }) => givenById !== null)).toStrictEqual([true, false]);

    expect(after.map(({ rules }) => readTestRules(rules).window?.lastDay)).toStrictEqual([
      "2026-09-16",
      "2026-09-16",
    ]);
  });

  it("stops a student in the middle of it when its last day moves earlier", async () => {
    const roundId = await town.giveRoundTo(town.townId);
    await town.follow();
    const own = (await school.copies()).find(({ className }) => className === "6A");
    const assignmentId = own?.id ?? "";
    await school.asPrincipal();
    const change = { kind: "way", way: "screens" } as const;
    await ready(changeSchool(changeTest, { assignmentId, change }));
    const when = { ...WHEN, lastDay: LAST_DAY };
    await ready(changeSchool(giveTest, { assignmentId, when }));
    await school.asStudent(ANA);
    const { workId } = await ready(changeSchool(startTest, { assignmentId }));

    await town.signIn();
    await ready(changeSchool(moveRound, { lastDay: "2026-09-16", roundId }));
    await town.follow();

    const [work, copies] = await Promise.all([
      school.within((db) => db.query.works.findFirst({ where: { id: workId } })),
      school.copies(),
    ]);

    const closesAt = copies.find(({ id }) => id === assignmentId)?.dueAt;

    expect(closesAt?.getTime()).toBeLessThan(new Date("2026-09-17T12:00:00Z").getTime());
    expect(work?.endsAt).toStrictEqual(closesAt);
  });

  it("leaves a class nothing once it's taken back, and lets go after its last day", async () => {
    const roundId = await town.giveRoundTo(town.townId);
    await town.follow();
    await ready(changeSchool(takeBackRound, { roundId }));
    await town.follow();

    await expect(namesOf(school)).resolves.toStrictEqual([]);

    await ready(changeSchool(giveRound, { roundId }));
    await town.follow();

    await expect(namesOf(school)).resolves.toStrictEqual(["6A 6", "6B 6"]);

    const after = new Date("2026-09-20T15:00:00Z");
    vi.setSystemTime(after);
    await town.follow(after);

    await expect(town.owedOf(roundId)).resolves.toStrictEqual([]);

    await town.signIn();

    await expect(
      changeSchool(moveRound, { lastDay: "2026-09-25", roundId }),
    ).resolves.toMatchObject({ reason: "roundOver" });
  });
});
