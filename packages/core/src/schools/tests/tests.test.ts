import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInWithSchoolSession } from "../_test-utils/sign-in";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { listMyWork } from "../student/list-my-work";
import { correctGivenQuestions } from "./correct-given-tests";
import { type TestChange, changeTest, draftTest } from "./draft-test";
import { fixKey } from "./fix-key";
import { giveMoreTime, giveTest } from "./give-test";
import { seeOwnTest } from "./own-test";
import { rereadSheet, saveSheet } from "./save-sheet";
import { listTestsByNumber, seeTestPaper } from "./see-paper";
import { seeStudentTest } from "./see-student-test";
import { seeTest } from "./see-test";
import { swapSheets } from "./swap-sheets";
import { answerTest, beatTest, handInTest, startTest } from "./take-test";

const [ANA, BO, CY, DEE] = [
  ["Ana", "Sol"],
  ["Bo", "Lund"],
  ["Cy", "Okafor"],
  ["Dee", "Haddad"],
] as const;

type Name = readonly [string, string];

let school: Awaited<ReturnType<typeof makeOneSchool>>;
let skillId: string;
let itemIds: string[];

async function ready<Data>(
  answer: Promise<{ data?: Data; reason?: string; status: string }>,
): Promise<NonNullable<Data>> {
  const { data, reason, status } = await answer;

  if (status !== "ready" || data === undefined || data === null) {
    throw new Error(`Expected an answer, not ${status} ${reason ?? ""}`);
  }

  return data;
}

const options = (right: number) =>
  ["a cart", "a kite", "a drum", "a bell"].map((text, index) => ({
    isCorrect: index === right,
    misconception: null,
    reason: "It has wheels.",
    text,
  }));

async function makeBankItem(right: number) {
  const { id } = await itemFixture({
    content: {
      context: null,
      fixedOrder: false,
      image: null,
      options: options(right),
      question: "Which one rolls?",
      select: 1,
      visual: null,
    },
    format: "multipleChoice",
    skillId,
    stage: "youngTeens",
  });

  return id;
}

async function asStudent<T>(name: Name, act: () => Promise<T>): Promise<T> {
  await signInWithSchoolSession({ personId: school.personId(name), schoolId: school.schoolId });
  const result = await act();
  await school.signInPrincipal();
  return result;
}

async function draft(changes: readonly TestChange[] = []): Promise<string> {
  const { assignmentId } = await ready(
    changeSchool(draftTest, {
      classSubjectId: school.subjectId("6A", "math"),
      isFirst: false,
      itemIds,
      title: "Things that roll",
    }),
  );

  for (const change of changes) {
    // oxlint-disable-next-line no-await-in-loop -- One change after another, as a teacher makes them.
    await ready(changeSchool(changeTest, { assignmentId, change }));
  }

  return assignmentId;
}

async function give(changes: readonly TestChange[] = []): Promise<string> {
  const assignmentId = await draft(changes);
  await ready(changeSchool(giveTest, { assignmentId, when: null }));
  return assignmentId;
}

const paperOf = (assignmentId: string) => ready(askSchool(seeTestPaper, { assignmentId }));

/** A sheet as a phone sends it, with the right bubble filled on every row but the ones named. */
async function fill(
  assignmentId: string,
  name: Name,
  { as = name, wrong = [] }: { as?: Name; wrong?: readonly number[] } = {},
) {
  const { layouts, seenBy, sheets } = await paperOf(assignmentId);
  const sheet = sheets.find(({ enrollmentId }) => enrollmentId === school.enrollmentId(as));

  return {
    answers: (layouts[sheet?.variant ?? ""] ?? []).map(({ choices, questionId, right }, index) => ({
      choice: wrong.includes(index) ? ((right ?? 0) + 1) % choices : right,
      id: randomUUID(),
      picture: null,
      questionId,
    })),
    assignmentId,
    at: "2026-09-15T15:00:00.000Z",
    by: seenBy,
    enrollmentId: school.enrollmentId(as),
    sheet: sheet?.number ?? 0,
  };
}

const scoreOf = async (assignmentId: string, name: Name) => {
  const { students } = await ready(askSchool(seeTest, { assignmentId }));
  return students.find(({ personId }) => personId === school.personId(name))?.score;
};

const knows = (name: Name) =>
  school.within((db) =>
    db.mastery.findFirst({ where: { personId: school.personId(name), skillId } }),
  );

beforeEach(async () => {
  forbidAi();

  school = await makeOneSchool({
    classes: [
      { grade: "6", name: "6A", students: [ANA, BO, CY], subjects: ["math"] },
      { grade: "6", name: "6B", students: [DEE], subjects: ["math"] },
    ],
    // Students sign in only where two people are named to answer them.
    staff: [{ name: ["Carl", "Yoon"], role: "counselor" }],
  });

  ({ id: skillId } = await skillFixture());
  itemIds = await Promise.all([makeBankItem(0), makeBankItem(1), makeBankItem(2)]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("a test on paper", () => {
  it("is nobody's until it's given, and never changes after", async () => {
    const assignmentId = await draft();
    const mine = () => asStudent(ANA, () => ready(askSchool(listMyWork, {})));

    await expect(mine()).resolves.toMatchObject({ work: [] });

    await ready(changeSchool(giveTest, { assignmentId, when: null }));

    await expect(mine()).resolves.toMatchObject({ work: [{ id: assignmentId }] });

    const before = await paperOf(assignmentId);

    await expect(
      changeSchool(changeTest, { assignmentId, change: { itemId: itemIds[0] ?? "", kind: "add" } }),
    ).resolves.toMatchObject({ reason: "given", status: "refused" });

    // What's printed reads the same after the bank's own question was rewritten.
    await prisma.item.update({
      data: { content: { options: options(0), question: "Which one flies?" } },
      where: { id: itemIds[0] },
    });

    await expect(paperOf(assignmentId)).resolves.toStrictEqual(before);
  });

  it("counts a sheet once, and gives it to who wrote on it", async () => {
    const assignmentId = await give();
    const sheet = await fill(assignmentId, ANA, { wrong: [1] });

    await expect(changeSchool(saveSheet, sheet)).resolves.toMatchObject({ data: { isNew: true } });

    // The same page read again, with the marks it's read with this time.
    const again = await fill(assignmentId, ANA);

    await expect(changeSchool(saveSheet, again)).resolves.toMatchObject({ data: { isNew: false } });
    await expect(scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 2, of: 3 });

    await ready(changeSchool(saveSheet, await fill(assignmentId, BO)));

    await ready(
      changeSchool(swapSheets, {
        assignmentId,
        fromId: school.enrollmentId(ANA),
        toId: school.enrollmentId(BO),
      }),
    );

    await expect(scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 3, of: 3 });
    await expect(scoreOf(assignmentId, BO)).resolves.toMatchObject({ got: 2, of: 3 });
  });

  it("puts a row right that a phone read wrong, in the score and in what they know", async () => {
    const assignmentId = await give();
    const sheet = await fill(assignmentId, ANA, { wrong: [0, 1, 2] });
    await ready(changeSchool(saveSheet, sheet));
    const before = await knows(ANA);
    const [row] = (await paperOf(assignmentId)).layouts.A ?? [];

    await ready(
      changeSchool(rereadSheet, {
        assignmentId,
        choice: row?.right ?? null,
        enrollmentId: school.enrollmentId(ANA),
        questionId: row?.questionId ?? "",
      }),
    );

    await expect(scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 1, of: 3 });
    await expect(knows(ANA)).resolves.not.toMatchObject({ stability: before?.stability });
  });

  it("takes no sheet of another class, another test or a name that isn't in the class", async () => {
    const assignmentId = await give();
    const other = await give();
    const sheet = await fill(assignmentId, ANA);

    await expect(
      changeSchool(saveSheet, { ...sheet, enrollmentId: school.enrollmentId(DEE) }),
    ).resolves.toMatchObject({ reason: "notInClass", status: "refused" });

    await expect(changeSchool(saveSheet, { ...sheet, sheet: 77 })).resolves.toMatchObject({
      reason: "otherTest",
      status: "refused",
    });

    // The phone sees another test's number and says which one it is.
    const { number } = await paperOf(other);

    await expect(
      ready(askSchool(listTestsByNumber, { number, schoolId: school.schoolId })),
    ).resolves.toMatchObject({ found: { assignmentId: other, className: "6A" } });
  });
});

describe("a question whose key was wrong", () => {
  it("gives everyone its point, whoever's sheet comes later too, and counts what they know again", async () => {
    const assignmentId = await give();
    await ready(changeSchool(saveSheet, await fill(assignmentId, ANA, { wrong: [0] })));

    const [row] = (await paperOf(assignmentId)).layouts.A ?? [];
    const questionId = row?.questionId ?? "";
    const { questions } = await ready(askSchool(seeTest, { assignmentId }));
    const missed = questions.find(({ id }) => id === questionId);
    const right = missed?.choices.findIndex(({ count }) => count > 0) ?? -1;

    await ready(changeSchool(fixKey, { assignmentId, questionId, right }));

    await expect(scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 3, of: 3 });

    // Read after the fix, wrong by the old key and by the new one.
    await ready(changeSchool(saveSheet, await fill(assignmentId, BO)));

    await expect(scoreOf(assignmentId, BO)).resolves.toMatchObject({ got: 3, of: 3 });

    const answers = await school.within((db) =>
      db.workAnswer.findMany({
        select: { personId: true, points: true, verdict: true },
        where: { assignmentId, questionKey: questionId },
      }),
    );

    expect(answers).toHaveLength(2);

    expect(answers).toContainEqual({ personId: school.personId(ANA), points: 1, verdict: "right" });

    const history = await school.within((db) =>
      db.schoolHistory.count({ where: { capability: "fixKey", targetId: assignmentId } }),
    );

    expect(history).toBe(1);
  });

  it("is put right in every class that was given it once the bank's own question is", async () => {
    const assignmentId = await give();
    const [itemId = ""] = itemIds;
    await ready(changeSchool(saveSheet, await fill(assignmentId, ANA)));

    await correctGivenQuestions(itemId);

    await expect(scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 3, of: 3 });

    const { content } = await prisma.item.findUniqueOrThrow({ where: { id: itemId } });

    await prisma.item.update({
      data: { content: { ...(content as object), options: options(3) } },
      where: { id: itemId },
    });

    await correctGivenQuestions(itemId);
    await correctGivenQuestions(itemId);

    const { questions } = await ready(askSchool(seeTest, { assignmentId }));
    const fixed = questions.filter(({ fixedAt }) => fixedAt !== null);

    expect(fixed).toHaveLength(1);
    expect(fixed[0]?.choices.find(({ isRight }) => isRight)?.text).toBe("a bell");
    await expect(scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 3, of: 3 });

    const history = await school.within((db) =>
      db.schoolHistory.findMany({ where: { capability: "fixKey", targetId: assignmentId } }),
    );

    expect(history).toMatchObject([{ actorId: null }]);
  });
});

describe("a test on a screen", () => {
  const START = new Date("2026-09-15T15:00:00.000Z");
  const later = (minutes: number) => new Date(START.getTime() + minutes * 60_000);

  /** Only the clock moves: what the database waits for goes on. */
  const at = (minutes: number) => vi.setSystemTime(later(minutes));

  beforeEach(() => {
    vi.useFakeTimers({ now: START, toFake: ["Date"] });
  });

  const giveOnScreens = (minutes: number | null = 30) =>
    give([
      { kind: "way", way: "screens" },
      { kind: "minutes", minutes },
    ]);

  const see = (assignmentId: string) => ready(askSchool(seeOwnTest, { assignmentId }));

  const answer = (workId: string, questionId: string, submissionId = randomUUID()) =>
    changeSchool(answerTest, {
      answer: { selectedIndex: 0 },
      durationMs: 5000,
      questionId,
      submissionId,
      workId,
    });

  it("keeps the time on the server, through a closed lid, and ends when it's up", async () => {
    const assignmentId = await giveOnScreens();

    await asStudent(ANA, async () => {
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
    const assignmentId = await giveOnScreens(10);
    const start = () => ready(changeSchool(startTest, { assignmentId }));
    const { workId } = await asStudent(ANA, start);
    await asStudent(BO, start);
    at(1);

    await ready(
      changeSchool(giveMoreTime, {
        assignmentId,
        enrollmentId: school.enrollmentId(ANA),
        minutes: 15,
      }),
    );

    await expect(
      asStudent(ANA, () => ready(changeSchool(beatTest, { workId }))),
    ).resolves.toMatchObject({ leftMs: 24 * 60_000 });

    await expect(asStudent(BO, () => see(assignmentId))).resolves.toMatchObject({
      open: { leftMs: 9 * 60_000 },
    });
  });

  it("keeps the last answer to each question, says nothing of what's right, and is done once", async () => {
    const assignmentId = await giveOnScreens(null);

    await asStudent(ANA, async () => {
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

    const answers = await school.within((db) =>
      db.workAnswer.count({ where: { assignmentId, personId: school.personId(ANA) } }),
    );

    expect(answers).toBe(1);

    await expect(
      asStudent(DEE, () => askSchool(seeOwnTest, { assignmentId })),
    ).resolves.not.toMatchObject({ data: { title: "Things that roll" } });
  });
});

describe("the year's first test", () => {
  it("asks each student the next question their last answer calls for, and never twice the same", async () => {
    const levels = [-1, 0, 1];

    await Promise.all(
      itemIds.map((id, index) =>
        prisma.item.update({ data: { difficulty: levels[index] }, where: { id } }),
      ),
    );

    const { assignmentId } = await ready(
      changeSchool(draftTest, {
        classSubjectId: school.subjectId("6A", "math"),
        isFirst: true,
        itemIds,
        title: "What 6A already knows",
      }),
    );

    await ready(
      changeSchool(changeTest, { assignmentId, change: { kind: "way", way: "screens" } }),
    );

    await ready(changeSchool(giveTest, { assignmentId, when: null }));

    await asStudent(ANA, async () => {
      const { workId } = await ready(changeSchool(startTest, { assignmentId }));
      const { open, questions } = await ready(askSchool(seeOwnTest, { assignmentId }));

      expect(questions).toBe(2);
      expect(open?.questions).toHaveLength(1);

      const [first] = open?.questions ?? [];

      expect(first?.itemId).toBe(itemIds[1]);

      const place = first?.options?.indexOf("a kite") ?? -1;

      const { next } = await ready(
        changeSchool(answerTest, {
          answer: { selectedIndex: place },
          durationMs: 5000,
          questionId: first?.questionId ?? "",
          submissionId: randomUUID(),
          workId,
        }),
      );

      expect(next?.itemId).toBe(itemIds[2]);

      await expect(
        changeSchool(answerTest, {
          answer: { selectedIndex: 0 },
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
            durationMs: 5000,
            questionId: next?.questionId ?? "",
            submissionId: randomUUID(),
            workId,
          }),
        ),
      ).resolves.toMatchObject({ next: null });
    });
  });
});
