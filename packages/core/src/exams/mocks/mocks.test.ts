import { count, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { mockSession } from "../../_test-utils/mock-session";
import { pickItemInMock } from "../../_test-utils/shown-choice";
import { trackServerEvent } from "../../analytics/server";
import { registerFollowUpStarter } from "../../follow-ups/follow-up-starter";
import { awardMilestones } from "../../milestones/award-milestones";
import { grantGlasses } from "../../milestones/grant-glasses";
import { SESSION_NOW } from "../../sessions/_test-utils/session-goal";
import { answerRight, runningMock, scheduledMockSetup } from "./_test-utils/scheduled-mock";
import { settleHandedInMocks } from "./_test-utils/settle-handed-in";
import { startMock } from "./_test-utils/start-mock-block";
import { finishMock } from "./finish-mock";
import { getMock } from "./get-mock";
import { getMockExport } from "./get-mock-export";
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

async function answeredMock() {
  const { blockId, user } = await scheduledMockSetup();
  await startMock({ blockId, input: {} });
  await answerRight({ blockId, count: 9 });
  return { blockId, userId: user.id };
}

async function readChange(blockId: string) {
  const finished = await getMock(blockId);

  if (finished.status !== "ready") {
    throw new Error("Expected the finished mock");
  }

  return { preparation: finished.mock.result?.preparation, reached: finished.mock.reached };
}

/** What a settled mock's exported file says: every question, both answers, the unsure mark. */
async function expectExport(blockId: string) {
  const exported = await getMockExport(blockId);

  if (exported.status !== "ready") {
    throw new Error("Expected the mock's export");
  }

  const [first, , third] = exported.file.questions;

  expect(exported.file.questions).toHaveLength(9);
  expect(first).toMatchObject({ notSure: true, outcome: "wrong", seconds: 90 });
  expect(first?.yourAnswer).not.toBe(first?.rightAnswer);
  expect(third).toMatchObject({ outcome: "blank", yourAnswer: null });
  expect(exported.file.result).toMatchObject({ blank: 1, right: 6, total: 9 });
  expect(exported.file.mistakeCauses).not.toBeNull();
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
    const { blockId, goal, user } = await scheduledMockSetup();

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

    await expect(submitMockSection({ blockId, input: {}, section: 0 })).resolves.toMatchObject({
      status: "finished",
    });

    const handedIn = await getMock(blockId);

    expect(handedIn).toMatchObject({
      mock: {
        result: { blank: 1, correct: 6, net: null, scoring: "raw", total: 9 },
        settling: true,
        status: "finished",
      },
      status: "ready",
    });

    await settleHandedInMocks(user.id);
    const finished = await getMock(blockId);

    expect(finished).toMatchObject({ mock: { settling: false, status: "finished" } });

    expect(finished.status === "ready" && finished.mock.review).toStrictEqual(
      handedIn.status === "ready" && handedIn.mock.review,
    );

    await flush();

    const sent = vi
      .mocked(trackServerEvent)
      .mock.calls.map(([event]) => event)
      .filter((event) => event.name === "Mock Exam Completed");

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ properties: { correct: 6, questions: 9 } });

    const review = finished.status === "ready" ? finished.mock.review : [];

    expect(review).toMatchObject([
      { itemId: first?.itemId, number: 1, outcome: "wrong", seconds: 90, unsure: true },
      { itemId: second?.itemId, number: 2, outcome: "wrong", unsure: false },
      { itemId: third?.itemId, number: 3, outcome: "blank", unsure: false },
      { itemId: rest[0]?.itemId, number: 4, outcome: "right", unsure: true },
      ...rest
        .slice(1)
        .map((question) => ({ itemId: question.itemId, outcome: "right", unsure: false })),
    ]);

    await expectExport(blockId);

    const event = await db.query.learningEvents.findFirst({
      where: { goalId: goal.id, kind: "mock" },
    });

    expect(event).toMatchObject({ correctAnswers: 6, incorrectAnswers: 3 });

    await expect(submitMockSection({ blockId, input: {}, section: 0 })).resolves.toMatchObject({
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

    await expect(finishMock({ blockId, input: {} })).resolves.toMatchObject({ status: "finished" });

    await settleHandedInMocks(user.id);

    const finished = await getMock(blockId);

    expect(finished.status === "ready" && finished.mock.result).toMatchObject({
      blank: 6,
      correct: 3,
      total: 9,
      unansweredAtTimeout: 0,
    });

    const [attempts, mistakes] = await Promise.all([
      db.query.attempts.findMany({ where: { userId: user.id } }),
      db.$count(tables.mistakes, eq(tables.mistakes.userId, user.id)),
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

    await expect(finishMock({ blockId, input: {} })).resolves.toMatchObject({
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
    await settleHandedInMocks(user.id);
    const graded = await getMock(blockId);

    await expect(finishMock({ blockId, input: {} })).resolves.toMatchObject({ status: "finished" });

    await settleHandedInMocks(user.id);

    await expect(getMock(blockId)).resolves.toStrictEqual(graded);
    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(9);
  });

  it("finishes more simultaneous hand-ins of one sitting than the database pool holds", async () => {
    const { blockId, user } = await scheduledMockSetup();
    await startMock({ blockId, input: {} });
    await answerRight({ blockId, count: 9 });

    const outcomes = await Promise.allSettled(
      Array.from({ length: 12 }, () => finishMock({ blockId, input: {} })),
    );

    expect(
      outcomes.map((outcome) => outcome.status === "fulfilled" && outcome.value.status),
    ).toStrictEqual(Array.from({ length: 12 }, () => "finished"));

    await expect(
      db.$count(tables.followUps, matching.followUps({ kind: "settleMock", userId: user.id })),
    ).resolves.toBe(1);

    await settleHandedInMocks(user.id);

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(9);
  });

  it("starts a settlement whose first start was lost when the same hand-in comes again", async () => {
    const { blockId, userId } = await answeredMock();
    await finishMock({ blockId, input: {} });

    const flush = runDeferredWork();
    const starter = vi.fn(async (_userId: string) => null);
    registerFollowUpStarter(starter);

    onTestFinished(() => {
      globalThis.zoonkFollowUpStarter = undefined;
    });

    await expect(finishMock({ blockId, input: {} })).resolves.toMatchObject({
      mock: { settling: true },
      status: "finished",
    });

    await flush();

    expect(starter).toHaveBeenCalledExactlyOnceWith(userId);

    await settleHandedInMocks(userId);
    await flush();
    starter.mockClear();

    await finishMock({ blockId, input: {} });
    await flush();

    expect(starter).not.toHaveBeenCalled();
  });

  it("records nothing from a settlement that failed, and settles it once on the retry", async () => {
    const { blockId, userId } = await answeredMock();

    await expect(finishMock({ blockId, input: {} })).resolves.toMatchObject({ status: "finished" });

    vi.mocked(grantGlasses).mockRejectedValueOnce(new Error("Connection lost"));

    await expect(settleHandedInMocks(userId)).rejects.toThrow("Connection lost");

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, userId))).resolves.toBe(0);

    await expect(
      db.query.mockExams.findFirst({ where: { blockId } }).then(foundRow),
    ).resolves.toMatchObject({ result: { correct: 9, preparation: null }, status: "handedIn" });

    await settleHandedInMocks(userId);

    const perItem = await db
      .select({ total: count() })
      .from(tables.attempts)
      .where(eq(tables.attempts.userId, userId))
      .groupBy(tables.attempts.itemId);

    expect(perItem).toHaveLength(9);
    expect(perItem.every((row) => row.total === 1)).toBe(true);

    await expect(
      db.query.mockExams.findFirst({ where: { blockId } }).then(foundRow),
    ).resolves.toMatchObject({ status: "finished" });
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

    await expect(finishMock({ blockId: clean.blockId, input: {} })).resolves.toMatchObject({
      status: "finished",
    });

    await settleHandedInMocks(clean.userId);
    const once = await readChange(clean.blockId);

    expect(once.preparation?.after).toBeGreaterThan(once.preparation?.before ?? 1);
    expect(once.reached.level).not.toBeNull();

    const retried = await answeredMock();
    fail().mockRejectedValueOnce(new Error("Connection lost"));

    await expect(finishMock({ blockId: retried.blockId, input: {} })).resolves.toMatchObject({
      status: "finished",
    });

    await expect(settleHandedInMocks(retried.userId)).rejects.toThrow("Connection lost");

    vi.setSystemTime(SESSION_NOW.getTime() + later);
    await settleHandedInMocks(retried.userId);

    await expect(readChange(retried.blockId)).resolves.toStrictEqual(once);
  });
});
