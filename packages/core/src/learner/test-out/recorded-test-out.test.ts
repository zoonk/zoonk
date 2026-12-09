import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../../plans/_test-utils/plan-library";
import * as announcements from "../../plans/announce-tested-out-items";
import { createGoalPath } from "../../plans/create-goal-plan";
import { decidePathChange } from "../../plans/decide-plan-change";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { NOTHING_REACHED } from "../../sessions/reached";
import * as settlement from "../../stats/_utils/settle-answered-activity";
import { placementItemBank } from "../_test-utils/placement-tap-items";
import { getChapterTestOut } from "./get-chapter-test-out";
import { getRecordedTestOut } from "./get-recorded-test-out";
import { submitChapterTestOut } from "./submit-chapter-test-out";

const NOW = new Date("2026-09-30T12:00:00Z");

async function plannedGoal({
  graph,
  userId,
}: {
  graph: Awaited<ReturnType<typeof planLibraryFixture>>["graph"];
  userId: string;
}) {
  const { goal } = await unplannedGoalFixture({
    dailyMinutes: 60,
    settings: { startDate: "2026-09-30" },
    timezone: "UTC",
    userId,
  });

  await createGoalPath({ goalId: goal.id, graph });
  return goal;
}

async function setup() {
  const user = await userFixture();

  const library = await planLibraryFixture({
    phases: ["Basics", "Next"],
    skills: [
      { lessons: 6, phase: 0 },
      { lessons: 6, phase: 1 },
    ],
  });

  const goal = await plannedGoal({ graph: library.graph, userId: user.id });

  const [bank] = await Promise.all([
    placementItemBank(library.skills.map((skill) => skill.id)),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  const correct = new Map(bank.flat().map(({ answer, item }) => [item.id, answer]));

  mockSession(user.id);

  const chapterIds = library.chapters.map((chapter) => chapter.id);

  const tests = await Promise.all(
    chapterIds.map((chapterId) => getChapterTestOut({ chapterId, goalId: goal.id })),
  );

  const questions = tests.map((test) => (test.status === "ready" ? test.testOut.questions : []));

  const send = ({
    chapter = 0,
    goalId = goal.id,
    requestId,
    wrong = 0,
  }: {
    chapter?: number;
    goalId?: string;
    requestId: string;
    wrong?: number;
  }) =>
    submitChapterTestOut({
      chapterId: chapterIds[chapter] ?? "",
      goalId,
      input: {
        answers: (questions[chapter] ?? []).map((question, index) => ({
          answer:
            index < wrong
              ? { dontKnow: true }
              : (correct.get(question.itemId) ?? { dontKnow: true }),
          durationMs: 5000,
          itemId: question.itemId,
        })),
        requestId,
      },
    });

  return { chapterId: chapterIds[0] ?? "", chapterIds, goal, library, questions, send, user };
}

function sentAgain(first: Awaited<ReturnType<typeof submitChapterTestOut>>) {
  return {
    outcome: { ...(first.status === "ready" && first.outcome), reached: NOTHING_REACHED },
    status: "ready",
  };
}

async function countRecorded(userId: string) {
  const [events, attempts, day] = await Promise.all([
    prisma.learningEvent.count({ where: { lessonKind: "testOut", userId } }),
    prisma.attempt.count({ where: { userId } }),
    prisma.dailyProgress.findFirst({ where: { userId } }),
  ]);

  return { attempts, correctAnswers: day?.correctAnswers, events };
}

describe("a chapter test-out sent and read back", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["activity", "plan"] as const)(
    "recovers a pass interrupted while saving its %s",
    async (stage) => {
      const { goal, library, send, user } = await setup();
      const requestId = randomUUID();
      const shared = await plannedGoal({ graph: library.graph, userId: user.id });

      const readShared = () =>
        prisma.plan.findUniqueOrThrow({ select: { version: true }, where: { goalId: shared.id } });

      const announce = announcements.announceTestedOutItems;
      const interrupted = new Error("Test-out write interrupted");

      const fault =
        stage === "activity"
          ? vi.spyOn(settlement, "settleAnsweredActivity").mockRejectedValueOnce(interrupted)
          : vi.spyOn(announcements, "announceTestedOutItems").mockImplementation((input) => {
              if (input.goalId !== goal.id) {
                return announce(input);
              }

              return announce({
                ...input,
                extraWrites: async (...args) => {
                  await input.extraWrites?.(...args);
                  throw interrupted;
                },
              });
            });

      try {
        await expect(send({ requestId })).rejects.toThrow(interrupted);
      } finally {
        fault.mockRestore();
      }

      const sharedBeforeRetry = await readShared();

      await expect(prisma.attempt.count({ where: { userId: user.id } })).resolves.toBe(
        stage === "activity" ? 0 : 4,
      );

      const first = await send({ requestId, wrong: stage === "plan" ? 4 : 0 });

      await expect(readShared()).resolves.toStrictEqual({
        version: sharedBeforeRetry.version + (stage === "activity" ? 1 : 0),
      });

      expect(first).toMatchObject({
        outcome: {
          changeId: expect.any(String),
          correct: 4,
          lessonsSkipped: 6,
          passed: true,
          total: 4,
        },
        status: "ready",
      });

      await expect(send({ requestId })).resolves.toStrictEqual(sentAgain(first));

      await expect(countRecorded(user.id)).resolves.toStrictEqual({
        attempts: 4,
        correctAnswers: 4,
        events: 1,
      });

      await expect(
        prisma.dailyProgress.findFirstOrThrow({ where: { userId: user.id } }),
      ).resolves.toMatchObject({ lessonsCompleted: 1, timeSpentSeconds: 20 });

      await expect(
        prisma.planChange.count({ where: { kind: "testedOut", plan: { goalId: goal.id } } }),
      ).resolves.toBe(1);
    },
  );

  it("keeps the score but offers no undo for lessons returned before the plan retry", async () => {
    const { goal, send, user } = await setup();
    const requestId = randomUUID();

    const fault = vi
      .spyOn(announcements, "announceTestedOutItems")
      .mockRejectedValueOnce(new Error("Plan interrupted"));

    try {
      await expect(send({ requestId })).rejects.toThrow("Plan interrupted");
    } finally {
      fault.mockRestore();
    }

    await prisma.planItem.updateMany({
      data: { completedAt: null, status: "todo" },
      where: { plan: { goalId: goal.id }, status: "testedOut" },
    });

    await expect(send({ requestId, wrong: 4 })).resolves.toMatchObject({
      outcome: { changeId: null, correct: 4, passed: true, total: 4 },
      status: "ready",
    });

    await expect(countRecorded(user.id)).resolves.toStrictEqual({
      attempts: 4,
      correctAnswers: 4,
      events: 1,
    });

    await expect(
      prisma.planChange.count({ where: { kind: "testedOut", plan: { goalId: goal.id } } }),
    ).resolves.toBe(0);
  });

  it("replays the recorded result after source questions change, including for an older exam goal", async () => {
    const { goal, questions, send, user } = await setup();
    const requestId = randomUUID();
    const first = await send({ requestId });
    const counted = await countRecorded(user.id);

    await prisma.item.deleteMany({
      where: { id: { in: (questions[0] ?? []).map((asked) => asked.itemId) } },
    });

    await expect(send({ requestId })).resolves.toStrictEqual(sentAgain(first));

    await prisma.goal.update({
      data: { createdAt: new Date("2020-01-01T00:00:00Z"), kind: "exam" },
      where: { id: goal.id },
    });

    await expect(send({ requestId })).resolves.toStrictEqual(sentAgain(first));

    await expect(send({ requestId: randomUUID() })).resolves.toStrictEqual({
      status: "nothingToSkip",
    });

    await expect(countRecorded(user.id)).resolves.toStrictEqual(counted);
  });

  it("takes the same id sent for another chapter or goal as that test's own", async () => {
    const { chapterIds, goal, library, send, user } = await setup();
    const requestId = randomUUID();

    await send({ requestId });

    await expect(send({ chapter: 1, requestId, wrong: 2 })).resolves.toMatchObject({
      outcome: { changeId: null, correct: 2, passed: false },
      status: "ready",
    });

    const other = await plannedGoal({ graph: library.graph, userId: user.id });

    await expect(
      send({ chapter: 1, goalId: other.id, requestId, wrong: 2 }),
    ).resolves.toMatchObject({
      outcome: { changeId: null, correct: 0, passed: false },
      status: "ready",
    });

    await expect(
      getRecordedTestOut({ chapterId: chapterIds[0] ?? "", goalId: goal.id, requestId }),
    ).resolves.toMatchObject({ result: { correct: 4, passed: true }, status: "ready" });

    await expect(
      getRecordedTestOut({ chapterId: chapterIds[1] ?? "", goalId: goal.id, requestId }),
    ).resolves.toMatchObject({ result: { correct: 2, passed: false }, status: "ready" });

    await expect(countRecorded(user.id)).resolves.toMatchObject({ events: 3 });
  });

  it("adds a double submit to the day once", async () => {
    const { send, user } = await setup();
    const requestId = randomUUID();

    const [first, second] = await Promise.all([send({ requestId }), send({ requestId })]);

    const firstChange = first.status === "ready" ? first.outcome.changeId : null;

    expect(firstChange).toBeTruthy();
    expect(second.status === "ready" && second.outcome.changeId).toBe(firstChange);

    await expect(countRecorded(user.id)).resolves.toStrictEqual({
      attempts: 4,
      correctAnswers: 4,
      events: 1,
    });
  });

  it("records a failed double submit once", async () => {
    const { send, user } = await setup();
    const requestId = randomUUID();

    const results = await Promise.all([
      send({ requestId, wrong: 2 }),
      send({ requestId, wrong: 2 }),
    ]);

    results.forEach((result) => {
      expect(result).toMatchObject({
        outcome: { changeId: null, correct: 2, passed: false, total: 4 },
        status: "ready",
      });
    });

    await expect(countRecorded(user.id)).resolves.toStrictEqual({
      attempts: 4,
      correctAnswers: 2,
      events: 1,
    });
  });

  it("answers a retry with its receipt when a crash left the claim behind", async () => {
    const { send, user } = await setup();
    const requestId = randomUUID();
    const first = await send({ requestId });

    await prisma.testSubmissionClaim.create({
      data: { key: `chapter-test-out:${user.id}`, userId: user.id },
    });

    await expect(send({ requestId })).resolves.toStrictEqual(sentAgain(first));
  });

  it("takes more submissions at once than the database pool has connections", async () => {
    const { send } = await setup();
    const moreThanThePool = 12;

    const results = await Promise.allSettled(
      Array.from({ length: moreThanThePool }, () => send({ requestId: randomUUID() })),
    );

    expect(results.filter((result) => result.status === "rejected")).toStrictEqual([]);
  });

  it("reads a pass back as it was recorded, with its undo while the plan stands", async () => {
    const { chapterId, goal, send } = await setup();
    const requestId = randomUUID();
    const sent = await send({ requestId });
    const changeId = sent.status === "ready" ? sent.outcome.changeId : null;
    const lessonsSkipped = sent.status === "ready" ? sent.outcome.lessonsSkipped : 0;

    expect(changeId).toBeTruthy();
    expect(lessonsSkipped).toBeGreaterThan(0);

    const { result, writes } = await countDatabaseStatements(() =>
      getRecordedTestOut({ chapterId, goalId: goal.id, requestId }),
    );

    expect(writes).toBe(0);

    expect(result).toMatchObject({
      result: {
        canUndo: true,
        changeId,
        correct: 4,
        lessonsSkipped,
        passed: true,
        total: 4,
        undone: false,
        week: { kind: "week" },
      },
      status: "ready",
    });

    await decidePathChange({
      changeId: changeId ?? "",
      decision: { status: "undone" },
      goalId: goal.id,
    });

    await expect(
      getRecordedTestOut({ chapterId, goalId: goal.id, requestId }),
    ).resolves.toMatchObject({
      result: { canUndo: false, changeId, lessonsSkipped, passed: true, undone: true },
      status: "ready",
    });
  });

  it("offers an earlier result's undo only while the plan is as its skip left it", async () => {
    const { chapterIds, goal, send } = await setup();
    const [first, second] = [randomUUID(), randomUUID()];
    const passed = await send({ requestId: first });
    const later = await send({ chapter: 1, requestId: second });
    const changeId = passed.status === "ready" ? passed.outcome.changeId : null;
    const laterId = later.status === "ready" ? later.outcome.changeId : null;

    expect(changeId).toBeTruthy();
    expect(laterId).toBeTruthy();

    await expect(
      getRecordedTestOut({ chapterId: chapterIds[0] ?? "", goalId: goal.id, requestId: first }),
    ).resolves.toMatchObject({ result: { canUndo: false, changeId, undone: false } });

    await expect(
      getRecordedTestOut({ chapterId: chapterIds[1] ?? "", goalId: goal.id, requestId: second }),
    ).resolves.toMatchObject({
      result: { canUndo: true, changeId: laterId, undone: false, week: null },
    });
  });

  it("keeps the recorded Undo after the path refreshes for other lesson progress", async () => {
    const { chapterId, goal, send } = await setup();
    await refreshGoalPath({ goalId: goal.id });

    const requestId = randomUUID();
    const sent = await send({ requestId });
    const changeId = sent.status === "ready" && sent.outcome.changeId;

    if (!changeId) {
      throw new Error("Expected a test-out to skip lessons");
    }

    const other = await prisma.planItem.findFirstOrThrow({
      where: { kind: "lesson", plan: { goalId: goal.id }, status: "todo" },
    });

    await prisma.planItem.update({
      data: { completedAt: NOW, status: "done" },
      where: { id: other.id },
    });

    await expect(refreshGoalPath({ goalId: goal.id })).resolves.toStrictEqual({
      status: "refreshed",
    });

    await expect(
      getRecordedTestOut({ chapterId, goalId: goal.id, requestId }),
    ).resolves.toMatchObject({ result: { canUndo: true, changeId }, status: "ready" });

    await expect(
      decidePathChange({ changeId, decision: { status: "undone" }, goalId: goal.id }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(prisma.planItem.findUnique({ where: { id: other.id } })).resolves.toMatchObject({
      status: "done",
    });
  });

  it("finds no result for a test never sent, another chapter's or another learner's", async () => {
    const { chapterId, goal, send } = await setup();
    const requestId = randomUUID();

    await send({ requestId });

    await expect(
      getRecordedTestOut({ chapterId, goalId: goal.id, requestId: randomUUID() }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      getRecordedTestOut({ chapterId: randomUUID(), goalId: goal.id, requestId }),
    ).resolves.toStrictEqual({ status: "notFound" });

    const other = await userFixture();
    mockSession(other.id);

    await expect(
      getRecordedTestOut({ chapterId, goalId: goal.id, requestId }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
