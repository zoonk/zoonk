import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { asAnotherRequest } from "@zoonk/testing/one-connection-per-transaction";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { toMathTeacher } from "../_test-utils/math-teacher";
import { signInToSchool, signInWithSchoolSession } from "../_test-utils/sign-in";
import {
  ANA,
  BO,
  CY,
  DEE,
  type TestSchool,
  makeTestSchool,
  ready,
} from "../_test-utils/test-school";
import { type SchoolsDb } from "../access/in-schools";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { listToday } from "../day/list-today";
import { seeClassLearning } from "../day/see-class-learning";
import { seeStudentWork } from "../paths/see-student-work";
import { readAssignmentContent } from "../work/assignment-content";
import { checkAnswer, seeToCheck } from "../work/check-work";
import { seeClassWork } from "../work/see-class-work";
import { giveMoreTime, giveTest } from "./give-test";
import { seeTestToTake } from "./own-test";
import { seeStudentTest } from "./see-student-test";
import { answerTest, beatTest, handInTest, startTest } from "./take-test";

const START = new Date("2026-09-15T15:00:00.000Z");

function at(minutes: number) {
  vi.setSystemTime(new Date(START.getTime() + minutes * 60_000));
}

function giveOnScreens(school: TestSchool, minutes: number | null = 30) {
  return school.give([
    { kind: "way", way: "screens" },
    { kind: "minutes", minutes },
  ]);
}

const see = (assignmentId: string) => ready(askSchool(seeTestToTake, { assignmentId }));

function say(workId: string, questionId: string, selectedIndex = 0) {
  return {
    answer: { selectedIndex },
    at: new Date().toISOString(),
    durationMs: 5000,
    questionId,
    submissionId: randomUUID(),
    workId,
  };
}

function answer(workId: string, questionId: string) {
  return changeSchool(answerTest, say(workId, questionId));
}

/** A student's press that arrives while their teacher's change to the test isn't saved yet. */
function whileTeacherHolds<T>({
  assignmentId,
  change,
  press,
  school,
}: {
  assignmentId: string;
  change: (client: SchoolsDb) => PromiseLike<unknown>;
  press: () => Promise<T>;
  school: TestSchool;
}) {
  return school.within(async (client) => {
    await client.execute(
      sql`SELECT id FROM assignments WHERE id = ${assignmentId}::uuid FOR UPDATE`,
    );

    const [holder] = (await client.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`))
      .rows;

    const pressed = asAnotherRequest(press);
    await asAnotherRequest(() => waitForBlockedStatement(holder?.pid ?? 0, /FROM assignments/u));
    await change(client);
    return { pressed };
  });
}

describe("a test on a screen", () => {
  let school: TestSchool;

  beforeEach(async () => {
    forbidAi();
    school = await makeTestSchool();
    // Only the clock moves: what the database waits for goes on.
    vi.useFakeTimers({ now: START, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the time on the server, through a closed lid, and ends when it's up", async () => {
    const assignmentId = await giveOnScreens(school);

    await school.asStudent(ANA, async () => {
      const { workId } = await ready(changeSchool(startTest, { assignmentId }));
      const again = await ready(changeSchool(startTest, { assignmentId }));

      expect(again.workId).toBe(workId);

      at(1);

      await expect(changeSchool(beatTest, { workId })).resolves.toMatchObject({
        data: { isOver: false, leftMs: 29 * 60_000 },
      });

      // Ten minutes with no power: they come back to the time that was left, less the minute nobody can tell.
      at(11);
      const { open } = await see(assignmentId);

      expect(open?.leftMs).toBe(28 * 60_000);

      const [first, second] = open?.questions ?? [];
      await ready(answer(workId, first?.questionId ?? ""));

      const seen = await see(assignmentId);

      expect(seen.open?.questions[0]?.own).toStrictEqual({ selectedIndex: 0 });

      // The page beats to the end, and one last answer is on a slow line.
      for (const minutes of Array.from({ length: 28 }, (_, index) => 12 + index)) {
        at(minutes);
        // oxlint-disable-next-line no-await-in-loop -- Time goes one way.
        await changeSchool(beatTest, { workId });
      }

      at(39 + 20 / 60);

      await expect(answer(workId, second?.questionId ?? "")).resolves.toMatchObject({
        data: { isOver: false },
      });

      at(41);

      await expect(answer(workId, first?.questionId ?? "")).resolves.toMatchObject({
        data: { isOver: true },
      });

      await expect(see(assignmentId)).resolves.toMatchObject({ open: null, state: "done" });
    });

    vi.useRealTimers();

    const seen = await ready(
      askSchool(seeStudentTest, { assignmentId, enrollmentId: school.enrollmentId(ANA) }),
    );

    expect(seen.wasGoneMinutes).toBe(10);
    expect(seen.rows.filter(({ choice }) => choice !== null)).toHaveLength(2);
  });

  it("goes on for longer when their teacher says so, for one student and nobody else", async () => {
    const assignmentId = await giveOnScreens(school, 10);
    const start = () => ready(changeSchool(startTest, { assignmentId }));
    const { workId } = await school.asStudent(ANA, start);
    await school.asStudent(BO, start);
    at(1);

    await ready(
      changeSchool(giveMoreTime, {
        assignmentId,
        enrollmentId: school.enrollmentId(ANA),
        minutes: 15,
      }),
    );

    await expect(
      school.asStudent(ANA, () => ready(changeSchool(beatTest, { workId }))),
    ).resolves.toMatchObject({ leftMs: 24 * 60_000 });

    await expect(school.asStudent(BO, () => see(assignmentId))).resolves.toMatchObject({
      open: { leftMs: 9 * 60_000 },
    });
  });

  it("closes for everybody else when one student gets longer than the class", async () => {
    const assignmentId = await school.draft([
      { kind: "way", way: "screens" },
      { kind: "minutes", minutes: 30 },
    ]);

    // From 10:00 to 10:05 at school, five minutes of it with everybody there.
    await ready(
      changeSchool(giveTest, {
        assignmentId,
        when: { day: "2026-09-15", ends: "10:05", starts: "09:00" },
      }),
    );

    const start = () => changeSchool(startTest, { assignmentId });
    const { workId } = await school.asStudent(ANA, () => ready(start()));
    await school.asStudent(BO, start);
    at(4);

    await ready(
      changeSchool(giveMoreTime, {
        assignmentId,
        enrollmentId: school.enrollmentId(ANA),
        minutes: 10,
      }),
    );

    at(8);

    // Bo's page comes back from a lost line, whose time is never given back past the end.
    await expect(school.asStudent(BO, () => see(assignmentId))).resolves.toMatchObject({
      state: "done",
    });

    await expect(school.asStudent(CY, start)).resolves.toMatchObject({ reason: "closed" });

    await expect(
      school.asStudent(ANA, () => ready(changeSchool(beatTest, { workId }))),
    ).resolves.toMatchObject({ isOver: false });
  });

  it("goes by when each answer was said, whichever arrives last, and never by an earlier try", async () => {
    const assignmentId = await school.give([
      { kind: "way", way: "screens" },
      { kind: "tries", tries: 2 },
      { kind: "minutes", minutes: 30 },
    ]);

    const { first, workId } = await school.asStudent(ANA, async () => {
      const started = await ready(changeSchool(startTest, { assignmentId }));
      const { open } = await see(assignmentId);
      const questionId = open?.questions[0]?.questionId ?? "";
      const lost = say(started.workId, questionId, 0);
      at(1);
      const newer = say(started.workId, questionId, 1);

      const own = async () => {
        const seen = await see(assignmentId);
        return seen.open?.questions[0]?.own;
      };

      await ready(changeSchool(answerTest, newer));
      // One that never got through until now, and one sent twice.
      await ready(changeSchool(answerTest, lost));
      await ready(changeSchool(answerTest, newer));

      await expect(own()).resolves.toStrictEqual({ selectedIndex: 1 });

      await ready(changeSchool(handInTest, { workId: started.workId }));
      return { first: lost, workId: started.workId };
    });

    // Another try is there for them, as one.
    await expect(school.asStudent(ANA, () => see(assignmentId))).resolves.toMatchObject({
      isAgain: true,
      state: "open",
    });

    await school.asStudent(ANA, () => changeSchool(startTest, { assignmentId }));

    // Their teacher gives them longer, which is for the try they're in.
    await expect(
      ready(
        changeSchool(giveMoreTime, {
          assignmentId,
          enrollmentId: school.enrollmentId(ANA),
          minutes: 5,
        }),
      ),
    ).resolves.toStrictEqual({ works: 1 });

    at(2);

    await expect(
      school.asStudent(ANA, () =>
        changeSchool(answerTest, { ...first, at: new Date().toISOString(), workId }),
      ),
    ).resolves.toMatchObject({ data: { isOver: true } });
  });

  it("leaves what a student is still writing to them, and asks the teacher once it's over", async () => {
    const assignmentId = await school.give([
      { kind: "way", way: "screens" },
      { kind: "minutes", minutes: 30 },
      {
        kind: "own",
        question: { kind: "written", sample: "It has wheels", text: "Why does it roll?" },
        skillId: null,
      },
    ]);

    const { questionId, workId } = await school.asStudent(ANA, async () => {
      const started = await ready(changeSchool(startTest, { assignmentId }));
      const { open } = await see(assignmentId);
      const written = open?.questions.find(({ format }) => format === "typed");
      const said = say(started.workId, written?.questionId ?? "");
      await ready(changeSchool(answerTest, { ...said, answer: { text: "Because it's rou" } }));
      return said;
    });

    const readList = async () => {
      const { work } = await ready(askSchool(seeClassWork, { classId: school.classId("6A") }));
      return work.find(({ id }) => id === assignmentId);
    };

    const readQueue = () => ready(askSchool(seeToCheck, { assignmentId }));

    await expect(readList()).resolves.toMatchObject({ done: 0, toCheck: 0, way: "screens" });
    await expect(readQueue()).resolves.toMatchObject({ items: [] });

    const { id: answerId } = await school.within((client) =>
      client.query.workAnswers
        .findFirst({ where: { questionKey: questionId, workId } })
        .then(foundRow),
    );

    const check = () =>
      changeSchool(checkAnswer, { answerId, verdict: "right", words: "Good", workId });

    await expect(check()).resolves.toMatchObject({ reason: "notHandedIn" });

    // The lid stays closed. A week later its time is long over, though nobody handed it in.
    vi.setSystemTime(new Date("2026-09-22T15:00:00Z"));
    await school.signIn();

    await expect(readList()).resolves.toMatchObject({ done: 1, toCheck: 1 });
    await expect(readQueue()).resolves.toMatchObject({ items: [{ text: "Because it's rou" }] });

    await ready(check());

    await expect(readList()).resolves.toMatchObject({ done: 1, toCheck: 0 });
    await expect(readQueue()).resolves.toMatchObject({ items: [] });
  });

  it("tells a teacher nothing of a test still going, in their day or their class", async () => {
    vi.useRealTimers();
    const teacher = await userFixture({ name: "Grace Lin" });
    school = await makeTestSchool({ staff: [toMathTeacher(teacher.email)] });
    vi.useFakeTimers({ now: START, toFake: ["Date"] });

    const assignmentId = await school.give([
      { kind: "way", way: "screens" },
      {
        kind: "own",
        question: { kind: "written", sample: "It has wheels", text: "Why does it roll?" },
        skillId: null,
      },
    ]);

    // Two of three choosing the same wrong answer is a group the class's page names.
    const takeWrong = async () => {
      const { workId } = await ready(changeSchool(startTest, { assignmentId }));
      const { open } = await see(assignmentId);
      const written = open?.questions.find(({ format }) => format === "typed");
      const rolls = open?.questions.find(({ options }) => options?.includes("a cart"));
      const wrong = rolls?.options?.findIndex((option) => option !== "a cart");

      await ready(changeSchool(answerTest, say(workId, rolls?.questionId ?? "", wrong)));

      await ready(
        changeSchool(answerTest, {
          ...say(workId, written?.questionId ?? ""),
          answer: { text: "Because it's round" },
        }),
      );

      return workId;
    };

    const ofAna = await school.asStudent(ANA, takeWrong);
    const ofBo = await school.asStudent(BO, takeWrong);

    const lookAsTeacher = async () => {
      await signInToSchool(teacher);
      const { toCheck } = await ready(askSchool(listToday, {}));

      const { groups } = await ready(
        askSchool(seeClassLearning, { classSubjectId: school.subjectId("6A", "math") }),
      );

      return { stuck: groups[0]?.personIds.length ?? 0, toRead: toCheck[0]?.count ?? 0 };
    };

    await expect(lookAsTeacher()).resolves.toStrictEqual({ stuck: 0, toRead: 0 });

    at(1);
    await school.asStudent(ANA, () => ready(changeSchool(handInTest, { workId: ofAna })));

    await expect(lookAsTeacher()).resolves.toStrictEqual({ stuck: 0, toRead: 1 });

    await school.asStudent(BO, () => ready(changeSchool(handInTest, { workId: ofBo })));

    await expect(lookAsTeacher()).resolves.toStrictEqual({ stuck: 2, toRead: 2 });
  });

  it("takes back what a student clears, and shows it to nobody before they're done", async () => {
    const assignmentId = await giveOnScreens(school, null);
    const seeSheet = { assignmentId, enrollmentId: school.enrollmentId(ANA) };

    const countSaid = () =>
      school.within((client) =>
        client.$count(
          tables.workAnswers,
          matching.workAnswers({
            personId: school.personId(ANA),
            verdict: { in: ["right", "wrong"] },
          }),
        ),
      );

    const { said, workId } = await school.asStudent(ANA, async () => {
      const started = await ready(changeSchool(startTest, { assignmentId }));
      const { open } = await see(assignmentId);
      const [first] = open?.questions ?? [];
      const place = first?.options?.indexOf("a cart") ?? -1;
      const answered = say(started.workId, first?.questionId ?? "", place);
      await ready(changeSchool(answerTest, answered));
      return { said: answered, workId: started.workId };
    });

    await expect(countSaid()).resolves.toBe(1);
    await expect(askSchool(seeStudentTest, seeSheet)).resolves.toMatchObject({ data: null });

    at(1);

    await school.asStudent(ANA, async () => {
      const cleared = { ...say(workId, said.questionId), answer: null };
      await ready(changeSchool(answerTest, cleared));
      // The number they cleared, sent again by a page that never heard back.
      await ready(changeSchool(answerTest, said));

      await expect(see(assignmentId)).resolves.toMatchObject({
        open: { questions: [{ own: null }, {}, {}] },
      });

      await ready(changeSchool(handInTest, { workId }));
    });

    await expect(countSaid()).resolves.toBe(0);

    const sheet = await ready(askSchool(seeStudentTest, seeSheet));

    expect(sheet.rows.every(({ choice }) => choice === null)).toBe(true);
  });

  it("saves an answer that comes in while the class gets more time", async () => {
    const assignmentId = await giveOnScreens(school);

    const sent = await school.asStudent(ANA, async () => {
      const { workId } = await ready(changeSchool(startTest, { assignmentId }));
      const { open } = await see(assignmentId);
      return say(workId, open?.questions[0]?.questionId ?? "");
    });

    await signInWithSchoolSession({ personId: school.personId(ANA), schoolId: school.schoolId });

    const saving = await whileTeacherHolds({
      assignmentId,
      change: (client) =>
        client
          .update(tables.works)
          .set({ endsAt: new Date(START.getTime() + 60 * 60_000) })
          .where(eq(tables.works.id, sent.workId)),
      press: () => changeSchool(answerTest, sent),
      school,
    });

    await expect(saving.pressed).resolves.toMatchObject({
      data: { isOver: false, leftMs: 60 * 60_000 },
    });
  });

  it("starts for nobody who pressed as their teacher ended it", async () => {
    const assignmentId = await giveOnScreens(school, null);
    await signInWithSchoolSession({ personId: school.personId(ANA), schoolId: school.schoolId });

    const ending = await whileTeacherHolds({
      assignmentId,
      change: (client) =>
        client
          .update(tables.assignments)
          .set({ dueAt: new Date(START.getTime() - 1000) })
          .where(eq(tables.assignments.id, assignmentId)),
      press: () => changeSchool(startTest, { assignmentId }),
      school,
    });

    await expect(ending.pressed).resolves.toMatchObject({ status: "refused" });
  });

  it("keeps the last answer to each question, says nothing of what's right, and is done once", async () => {
    const assignmentId = await giveOnScreens(school, null);

    await school.asStudent(ANA, async () => {
      const { workId } = await ready(changeSchool(startTest, { assignmentId }));
      const { open } = await see(assignmentId);

      expect(JSON.stringify(open)).not.toMatch(/isCorrect|It has wheels|verdict/u);

      const questionId = open?.questions[0]?.questionId ?? "";
      const said = await answer(workId, questionId);

      expect(JSON.stringify(said)).not.toMatch(/right|wrong/u);

      await ready(answer(workId, questionId));
      await ready(changeSchool(handInTest, { workId }));

      await expect(answer(workId, questionId)).resolves.toMatchObject({ data: { isOver: true } });

      await expect(changeSchool(startTest, { assignmentId })).resolves.toMatchObject({
        reason: "done",
        status: "refused",
      });
    });

    const answers = await school.within((client) =>
      client.$count(
        tables.workAnswers,
        matching.workAnswers({ assignmentId, personId: school.personId(ANA) }),
      ),
    );

    expect(answers).toBe(1);

    await expect(
      school.asStudent(DEE, () => askSchool(seeTestToTake, { assignmentId })),
    ).resolves.not.toMatchObject({ data: { title: "Things that roll" } });
  });
});

describe("the year's first test", () => {
  let school: TestSchool;

  /** The bank's question behind each of the test's, which only the server knows. */
  const readItems = async (assignmentId: string) => {
    const { content } = await school.within((client) =>
      client.query.assignments.findFirst({ where: { id: assignmentId } }).then(foundRow),
    );

    const { questions } = readAssignmentContent({ content, kind: "test" });
    return new Map(questions.map(({ id, itemId }) => [id, itemId]));
  };

  beforeEach(async () => {
    forbidAi();
    school = await makeTestSchool();
  });

  it("asks each student the next question their last answer calls for, and never twice the same", async () => {
    const levels = [-1, 0, 1];
    const enrollmentId = school.enrollmentId(ANA);

    await Promise.all(
      school.itemIds.map((id, index) =>
        db
          .update(tables.items)
          .set({ difficulty: levels[index] })
          .where(eq(tables.items.id, id))
          .returning()
          .then(foundRow),
      ),
    );

    // Their teacher asked for fewer questions when it was on paper, and a screen already asks fewer.
    const assignmentId = await school.give(
      [
        { enrollmentId, isLarge: true, isShort: true, kind: "fit" },
        { kind: "way", way: "screens" },
      ],
      true,
    );

    await school.asStudent(ANA, async () => {
      const { workId } = await ready(changeSchool(startTest, { assignmentId }));
      const { open, questions } = await ready(askSchool(seeTestToTake, { assignmentId }));

      expect(questions).toBe(2);
      expect(open?.questions).toHaveLength(1);

      const [first] = open?.questions ?? [];

      const itemOf = await readItems(assignmentId);

      expect(itemOf.get(first?.questionId ?? "")).toBe(school.itemIds[1]);
      // Elsewhere in Zoonk that id is enough to ask about the question.
      expect(JSON.stringify(open)).not.toContain(school.itemIds[1]);

      const place = first?.options?.indexOf("a kite") ?? -1;

      const { next } = await ready(
        changeSchool(answerTest, {
          answer: { selectedIndex: place },
          at: new Date().toISOString(),
          durationMs: 5000,
          questionId: first?.questionId ?? "",
          submissionId: randomUUID(),
          workId,
        }),
      );

      expect(itemOf.get(next?.questionId ?? "")).toBe(school.itemIds[2]);

      await expect(
        changeSchool(answerTest, {
          answer: { selectedIndex: 0 },
          at: new Date().toISOString(),
          durationMs: 5000,
          questionId: first?.questionId ?? "",
          submissionId: randomUUID(),
          workId,
        }),
      ).resolves.toMatchObject({ reason: "otherQuestion", status: "refused" });

      await expect(
        ready(
          changeSchool(answerTest, {
            answer: { selectedIndex: 0 },
            at: new Date().toISOString(),
            durationMs: 5000,
            questionId: next?.questionId ?? "",
            submissionId: randomUUID(),
            workId,
          }),
        ),
      ).resolves.toMatchObject({ next: null });

      await ready(changeSchool(handInTest, { workId }));
    });

    // The third one of the skill was never asked, so their teacher sees nothing missing.
    const seen = await ready(askSchool(seeStudentTest, { assignmentId, enrollmentId }));

    expect(
      seen?.rows.map(({ choice, number }) => ({ isBlank: choice === null, number })),
    ).toStrictEqual([
      { isBlank: false, number: 1 },
      { isBlank: false, number: 2 },
    ]);

    expect(seen?.score.of).toBe(seen?.rows.reduce((sum, { outOf }) => sum + outOf, 0));

    // Nor does what they did say it was out of three.
    const personId = school.personId(ANA);

    await expect(ready(askSchool(seeStudentWork, { personId }))).resolves.toMatchObject({
      done: [{ assignmentId, marks: { of: 2 } }],
    });
  });
});
