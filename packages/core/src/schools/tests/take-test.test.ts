import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANA, BO, DEE, type TestSchool, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { readAssignmentContent } from "../work/assignment-content";
import { giveMoreTime } from "./give-test";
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

function answer(workId: string, questionId: string, submissionId: string = randomUUID()) {
  return changeSchool(answerTest, {
    answer: { selectedIndex: 0 },
    at: new Date().toISOString(),
    durationMs: 5000,
    questionId,
    submissionId,
    workId,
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

    const answers = await school.within((db) =>
      db.workAnswer.count({ where: { assignmentId, personId: school.personId(ANA) } }),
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
    const { content } = await school.within((db) =>
      db.assignment.findUniqueOrThrow({ where: { id: assignmentId } }),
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

    await Promise.all(
      school.itemIds.map((id, index) =>
        prisma.item.update({ data: { difficulty: levels[index] }, where: { id } }),
      ),
    );

    const assignmentId = await school.give([{ kind: "way", way: "screens" }], true);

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
    });
  });
});
