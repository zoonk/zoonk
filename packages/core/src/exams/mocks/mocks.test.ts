import { prisma } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { mockSession } from "../../_test-utils/mock-session";
import { pickItemInMock } from "../../_test-utils/shown-choice";
import { trackServerEvent } from "../../analytics/server";
import { awardMilestones } from "../../milestones/award-milestones";
import { grantGlasses } from "../../milestones/grant-glasses";
import { SESSION_NOW } from "../../sessions/_test-utils/session-goal";
import { answerRight, runningMock, scheduledMockSetup } from "./_test-utils/scheduled-mock";
import { startMock } from "./_test-utils/start-mock-block";
import { finishMock } from "./finish-mock";
import { getMock } from "./get-mock";
import { saveMockAnswer } from "./save-mock-answer";
import { submitMockSection } from "./submit-mock-section";

vi.mock(import("../../milestones/grant-glasses"), async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, grantGlasses: vi.fn(actual.grantGlasses) };
});

vi.mock(import("../../milestones/award-milestones"), async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, awardMilestones: vi.fn(actual.awardMilestones) };
});

async function answeredMock(): Promise<string> {
  const { blockId } = await scheduledMockSetup();
  await startMock({ blockId, input: {} });
  await answerRight({ blockId, count: 9 });
  return blockId;
}

async function readChange(blockId: string) {
  const finished = await getMock(blockId);

  if (finished.status !== "ready") {
    throw new Error("Expected the finished mock");
  }

  return { preparation: finished.mock.result?.preparation, reached: finished.mock.reached };
}

describe("mock exams", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs without feedback and grades once handed in", async () => {
    const flush = runDeferredWork();
    const { blockId, goal } = await scheduledMockSetup();

    await expect(startMock({ blockId, input: {} })).resolves.toStrictEqual({ status: "ready" });

    const running = await runningMock(blockId);
    const questions = running.current?.questions ?? [];

    expect(questions).toHaveLength(9);
    expect(JSON.stringify(questions)).not.toContain("isCorrect");

    const [first, second, third, ...rest] = questions;

    await saveMockAnswer({
      blockId,
      input: {
        answer: await pickItemInMock({
          itemId: first?.itemId ?? "",
          mockId: blockId,
          right: false,
        }),
        durationMs: 90_000,
        flagged: true,
        itemId: first?.itemId ?? "",
      },
    });

    await saveMockAnswer({
      blockId,
      input: {
        answer: await pickItemInMock({
          itemId: second?.itemId ?? "",
          mockId: blockId,
          right: false,
        }),
        durationMs: 60_000,
        flagged: false,
        itemId: second?.itemId ?? "",
      },
    });

    await saveMockAnswer({
      blockId,
      input: { answer: null, durationMs: 10_000, flagged: false, itemId: third?.itemId ?? "" },
    });

    await Promise.all(
      rest.map(async (question, index) =>
        saveMockAnswer({
          blockId,
          input: {
            answer: await pickItemInMock({ itemId: question.itemId, mockId: blockId }),
            durationMs: 30_000,
            flagged: index === 0,
            itemId: question.itemId,
          },
        }),
      ),
    );

    await expect(submitMockSection({ blockId, input: {}, section: 0 })).resolves.toStrictEqual({
      status: "finished",
    });

    const finished = await getMock(blockId);

    expect(finished).toMatchObject({
      mock: {
        result: { blank: 1, correct: 6, net: null, scoring: "raw", total: 9 },
        status: "finished",
      },
      status: "ready",
    });

    await flush();

    const sent = vi
      .mocked(trackServerEvent)
      .mock.calls.map(([event]) => event)
      .filter((event) => event.name === "Big Challenge Finished");

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ properties: { correct: 6, questions: 9 } });

    const review = finished.status === "ready" ? finished.mock.review : [];

    expect(review).toMatchObject([
      { itemId: first?.itemId, number: 1, outcome: "wrong", unsure: true },
      { itemId: second?.itemId, number: 2, outcome: "wrong", unsure: false },
      { itemId: third?.itemId, number: 3, outcome: "blank", unsure: false },
      { itemId: rest[0]?.itemId, number: 4, outcome: "right", unsure: true },
    ]);

    const event = await prisma.learningEvent.findFirst({
      where: { goalId: goal.id, kind: "mock" },
    });

    expect(event).toMatchObject({ correctAnswers: 6, incorrectAnswers: 3 });

    await expect(submitMockSection({ blockId, input: {}, section: 0 })).resolves.toStrictEqual({
      status: "finished",
    });
  });

  it("takes no answers once a section's time has run out", async () => {
    const { blockId } = await scheduledMockSetup();
    await startMock({ blockId, input: {} });

    const running = await runningMock(blockId);
    const itemId = running.current?.questions[0]?.itemId ?? "";

    vi.setSystemTime(
      new Date(SESSION_NOW.getTime() + running.minutes * MS_PER_MINUTE + MS_PER_MINUTE),
    );

    await expect(
      saveMockAnswer({
        blockId,
        input: { answer: { selectedIndex: 0 }, durationMs: 1000, flagged: false, itemId },
      }),
    ).resolves.toStrictEqual({ status: "timeUp" });

    await submitMockSection({ blockId, input: {}, section: 0 });
    const finished = await getMock(blockId);

    expect(finished.status === "ready" && finished.mock.result).toMatchObject({
      blank: 9,
      unansweredAtTimeout: 9,
    });
  });

  it("is not found for another learner", async () => {
    const { blockId } = await scheduledMockSetup();
    const other = await userFixture();

    mockSession(other.id);

    await expect(getMock(blockId)).resolves.toStrictEqual({ status: "notFound" });
    await expect(startMock({ blockId, input: {} })).resolves.toStrictEqual({ status: "notFound" });
  });
});

describe(finishMock, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("leaves early: unanswered questions count as blank, not timed out, and stay out of the notebook", async () => {
    const { blockId, user } = await scheduledMockSetup();
    await startMock({ blockId, input: {} });
    await answerRight({ blockId, count: 3 });

    await expect(finishMock({ blockId, input: {} })).resolves.toStrictEqual({ status: "finished" });

    const finished = await getMock(blockId);

    expect(finished.status === "ready" && finished.mock.result).toMatchObject({
      blank: 6,
      correct: 3,
      total: 9,
      unansweredAtTimeout: 0,
    });

    const [attempts, mistakes] = await Promise.all([
      prisma.attempt.findMany({ where: { userId: user.id } }),
      prisma.mistake.count({ where: { userId: user.id } }),
    ]);

    expect(attempts).toHaveLength(9);

    expect(
      attempts.filter((attempt) => attempt.isCorrect).map(({ evidence }) => evidence),
    ).toStrictEqual(["independent", "independent", "independent"]);

    expect(attempts.filter((attempt) => !attempt.isCorrect)).toHaveLength(6);

    expect(
      attempts.filter((attempt) => !attempt.isCorrect).every(({ evidence }) => evidence === null),
    ).toBe(true);

    expect(mistakes).toBe(0);
  });

  it("ends only the learner's own running mock, and grades it once", async () => {
    const { blockId, user } = await scheduledMockSetup();

    await expect(finishMock({ blockId, input: {} })).resolves.toStrictEqual({
      status: "notRunning",
    });

    await startMock({ blockId, input: {} });
    await answerRight({ blockId, count: 9 });

    const other = await userFixture();
    mockSession(other.id);

    await expect(finishMock({ blockId, input: {} })).resolves.toStrictEqual({ status: "notFound" });

    mockSession(null);

    await expect(finishMock({ blockId, input: {} })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    mockSession(user.id);
    await finishMock({ blockId, input: {} });
    const graded = await getMock(blockId);

    await expect(finishMock({ blockId, input: {} })).resolves.toStrictEqual({ status: "finished" });

    await expect(getMock(blockId)).resolves.toStrictEqual(graded);
    await expect(prisma.attempt.count({ where: { userId: user.id } })).resolves.toBe(9);
  });

  it("finishes more simultaneous hand-ins of one sitting than the database pool holds", async () => {
    const { blockId, user } = await scheduledMockSetup();
    await startMock({ blockId, input: {} });
    await answerRight({ blockId, count: 9 });

    const outcomes = await Promise.allSettled(
      Array.from({ length: 12 }, () => finishMock({ blockId, input: {} })),
    );

    expect(outcomes).toStrictEqual(
      Array.from({ length: 12 }, () => ({ status: "fulfilled", value: { status: "finished" } })),
    );

    await expect(prisma.attempt.count({ where: { userId: user.id } })).resolves.toBe(9);
  });

  it("grades a hand-in whose grading request died once its claim runs out", async () => {
    const { blockId } = await scheduledMockSetup();
    await startMock({ blockId, input: {} });
    await answerRight({ blockId, count: 9 });

    await prisma.mockExam.update({
      data: {
        handInClaimedAt: new Date(SESSION_NOW.getTime() - 6 * MS_PER_MINUTE),
        sectionIndex: 1,
      },
      where: { blockId },
    });

    await expect(finishMock({ blockId, input: {} })).resolves.toStrictEqual({ status: "finished" });

    const finished = await getMock(blockId);

    expect(finished.status === "ready" && finished.mock.result).toMatchObject({ correct: 9 });
  });

  it("grades a finish that stopped halfway on the next try, recording each answer once", async () => {
    const { blockId, user } = await scheduledMockSetup();
    await startMock({ blockId, input: {} });
    const running = await answerRight({ blockId, count: 9 });
    const firstItemId = running.current?.questions[0]?.itemId ?? "";

    const [block, item, mock] = await Promise.all([
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } }),
      prisma.item.findUniqueOrThrow({ where: { id: firstItemId } }),
      prisma.mockExam.findUniqueOrThrow({ where: { blockId } }),
    ]);

    await Promise.all([
      prisma.mockExam.update({ data: { sectionIndex: 1 }, where: { id: mock.id } }),
      attemptFixture({
        itemId: item.id,
        mockExamId: mock.id,
        skillId: item.skillId,
        studySessionId: block.sessionId,
        userId: user.id,
      }),
    ]);

    await expect(finishMock({ blockId, input: {} })).resolves.toStrictEqual({ status: "finished" });

    const [finished, perItem] = await Promise.all([
      getMock(blockId),
      prisma.attempt.groupBy({ _count: true, by: ["itemId"], where: { userId: user.id } }),
    ]);

    expect(finished.status === "ready" && finished.mock.result).toMatchObject({
      correct: 9,
      total: 9,
    });

    expect(perItem).toHaveLength(9);
    expect(perItem.every((row) => row._count === 1)).toBe(true);
  });

  it.each([
    {
      fail: () => vi.mocked(grantGlasses),
      later: MS_PER_DAY,
      retry: "a day after its final write",
    },
    {
      fail: () => vi.mocked(awardMilestones),
      later: 0,
      retry: "right after its credit's milestones",
    },
  ])("shows the same change on a retry $retry failed", async ({ fail, later }) => {
    const clean = await answeredMock();

    await expect(finishMock({ blockId: clean, input: {} })).resolves.toStrictEqual({
      status: "finished",
    });

    const once = await readChange(clean);

    expect(once.preparation?.after).toBeGreaterThan(once.preparation?.before ?? 1);
    expect(once.reached.level).not.toBeNull();

    const retried = await answeredMock();
    fail().mockRejectedValueOnce(new Error("Connection lost"));

    await expect(finishMock({ blockId: retried, input: {} })).rejects.toThrow("Connection lost");

    vi.setSystemTime(SESSION_NOW.getTime() + later);

    await expect(finishMock({ blockId: retried, input: {} })).resolves.toStrictEqual({
      status: "finished",
    });

    await expect(readChange(retried)).resolves.toStrictEqual(once);
  });
});
