import { gradeTypedAnswer } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../../_test-utils/learner-lock";
import { startStudyBlock } from "../../sessions/start-study-block";
import {
  choiceItems,
  modelVerdict,
  pick,
  sittingFixture,
  type,
  typedItem,
} from "./_test-utils/practice-sitting";
import { scheduledMockSetup } from "./_test-utils/scheduled-mock";
import { settleHandedInMocks } from "./_test-utils/settle-handed-in";
import { startMock } from "./_test-utils/start-mock-block";
import { loadAnytimeMockSetup, resolveAnytimeOption } from "./_utils/anytime-mock-setup";
import { createAnytimeMock } from "./_utils/create-anytime-mock";
import { endMockBreak } from "./end-mock-break";
import { finishMock } from "./finish-mock";
import { mockConditionsSchema } from "./mock-contract";
import { settleMock } from "./settle-mock";
import { submitMockSection } from "./submit-mock-section";

async function inLockOrder<T>(userId: string, requests: (() => Promise<T>)[]): Promise<T[]> {
  const held = holdLearnerLock({ userId });
  const pid = await held.pid;
  const started: Promise<T>[] = [];

  try {
    for (const request of requests) {
      started.push(request());
      // oxlint-disable-next-line no-await-in-loop -- Each request queues for the lock after the one before it.
      await waitForBlockedStatement(pid, LEARNER_LOCK, started.length);
    }
  } finally {
    held.release();
    await held.done;
  }

  return Promise.all(started);
}

describe("mock writes under the learner's lock", () => {
  it("marks scheduled creation and expired unlink, while an existing sitting is unchanged", async () => {
    const { blockId, user } = await scheduledMockSetup();
    const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));
    await startStudyBlock({ blockId, input: {}, sessionId: block.sessionId });
    const held = holdLearnerLock({ userId: user.id });
    const pid = await held.pid;

    const starts = Promise.all([
      startMock({ blockId, input: {} }),
      startMock({ blockId, input: {} }),
    ]);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
    } finally {
      held.release();
      await held.done;
    }

    await starts;
    await startMock({ blockId, input: {} });
    const sitting = foundRow(await db.query.mockExams.findFirst({ where: { blockId } }));

    await db
      .update(tables.mockExams)
      .set({ sectionStartedAt: new Date(Date.now() - 86_400_000) })
      .where(eq(tables.mockExams.id, sitting.id));

    await startMock({ blockId, input: {} });

    await expect(
      db.query.mockExams.findFirst({ where: { id: sitting.id } }).then(foundRow),
    ).resolves.toMatchObject({ blockId: null });
  });

  it("serializes anytime starts at the learner row, with running retries unchanged", async () => {
    const { goal, user } = await scheduledMockSetup();
    const setup = await loadAnytimeMockSetup({ goal });

    const option = resolveAnytimeOption({
      choice: { shape: { area: null, day: null, kind: "full" } },
      setup,
    });

    if (!option) {
      throw new Error("Expected a full mock option");
    }

    const input = { goal, option, setup, userId: user.id };

    const held = holdLearnerLock({ userId: user.id });

    const pid = await held.pid;
    const requests = Promise.all([createAnytimeMock(input), createAnytimeMock(input)]);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
    } finally {
      held.release();
      await held.done;
    }

    const outcomes = await requests;

    expect(outcomes.map(({ status }) => status).toSorted()).toStrictEqual(["running", "started"]);
    await expect(createAnytimeMock(input)).resolves.toMatchObject({ status: "running" });
  });

  it("marks one section advance, then leaves duplicate submissions unchanged", async () => {
    const { mock, user } = await sittingFixture();
    const held = holdLearnerLock({ userId: user.id });
    const pid = await held.pid;

    const requests = Promise.all([
      submitMockSection({ blockId: mock.id, input: {}, section: 0 }),
      submitMockSection({ blockId: mock.id, input: {}, section: 0 }),
    ]);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
    } finally {
      held.release();
      await held.done;
    }

    const outcomes = await requests;

    expect(outcomes.map(({ status }) => status).toSorted()).toStrictEqual(["next", "notRunning"]);

    await expect(
      submitMockSection({ blockId: mock.id, input: {}, section: 0 }),
    ).resolves.toMatchObject({ status: "notRunning" });
  });

  it("serializes competing break ends at the learner marker and commits only one", async () => {
    const { mock, user } = await sittingFixture();

    await db
      .update(tables.mockExams)
      .set({ sectionStartedAt: new Date(Date.now() + 600_000) })
      .where(eq(tables.mockExams.id, mock.id));

    const held = holdLearnerLock({ userId: user.id });
    const pid = await held.pid;

    const requests = Promise.all([
      endMockBreak({ blockId: mock.id }),
      endMockBreak({ blockId: mock.id }),
    ]);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
    } finally {
      held.release();
      await held.done;
    }

    const outcomes = await requests;

    expect(outcomes.map(({ status }) => status).toSorted()).toStrictEqual([
      "notOnBreak",
      "started",
    ]);
  });

  it("grades a closed section's typed answer while the next one runs, so the hand-in needs no wait", async () => {
    const skill = await skillFixture();

    const [typed, choice] = await Promise.all([
      typedItem(skill.id),
      itemFixture({ content: choiceItemContent(), skillId: skill.id }),
    ]);

    const { mock, user } = await sittingFixture([
      { itemIds: [typed], questions: 1 },
      { itemIds: [choice.id], questions: 1 },
    ]);

    vi.mocked(gradeTypedAnswer).mockResolvedValue(modelVerdict(false));

    await type({ itemId: typed, mockId: mock.id, text: "goed" });

    await submitMockSection({ blockId: mock.id, input: {}, section: 0 });
    await settleHandedInMocks(user.id);

    expect(gradeTypedAnswer).toHaveBeenCalledOnce();

    await pick({ index: 1, itemId: choice.id, mockId: mock.id });

    await expect(finishMock({ blockId: mock.id, input: {} })).resolves.toMatchObject({
      mock: { result: { total: 2 }, settling: true, status: "finished" },
      status: "finished",
    });

    expect(gradeTypedAnswer).toHaveBeenCalledOnce();
  });

  it("credits a handed-in mock once when its settlements race, and a repeat changes nothing", async () => {
    const [itemId = ""] = await choiceItems(1);
    const { mock, user } = await sittingFixture([{ itemIds: [itemId], questions: 1 }]);

    await pick({ index: 0, itemId, mockId: mock.id });

    await expect(finishMock({ blockId: mock.id, input: {} })).resolves.toMatchObject({
      status: "finished",
    });

    const settle = () => settleMock({ mockId: mock.id, timeZone: "UTC", userId: user.id });
    await inLockOrder(user.id, [settle, settle]);

    const settled = foundRow(await db.query.mockExams.findFirst({ where: { id: mock.id } }));

    expect(settled).toMatchObject({
      result: { correct: 1, reached: expect.any(Object) },
      status: "finished",
    });

    await settle();

    await expect(
      db.query.mockExams.findFirst({ where: { id: mock.id } }).then(foundRow),
    ).resolves.toStrictEqual(settled);

    await expect(
      db.query.learningEvents.findMany({ where: { kind: "mock", userId: user.id } }),
    ).resolves.toMatchObject([{ contentIds: { mockExamId: mock.id }, lessonKind: "anytimeMock" }]);

    await expect(db.$count(tables.attempts, eq(tables.attempts.mockExamId, mock.id))).resolves.toBe(
      1,
    );
  });

  it("refuses a save that reaches the lock after its section was handed in", async () => {
    const [first = "", second = ""] = await choiceItems(2);

    const { mock, user } = await sittingFixture([
      { itemIds: [first], questions: 1 },
      { itemIds: [second], questions: 1 },
    ]);

    const [handIn, save] = await inLockOrder<{ status: string }>(user.id, [
      () => submitMockSection({ blockId: mock.id, input: {}, section: 0 }),
      () => pick({ index: 0, itemId: first, mockId: mock.id }),
    ]);

    expect(handIn).toMatchObject({ status: "next" });
    expect(save).toStrictEqual({ status: "notRunning" });

    await expect(
      db.$count(tables.mockExamAnswers, eq(tables.mockExamAnswers.mockExamId, mock.id)),
    ).resolves.toBe(0);
  });

  it("charges one answer change when two saves change the same review question at once", async () => {
    const itemIds = await choiceItems(2);
    const [first = ""] = itemIds;

    const { mock, user } = await sittingFixture([
      {
        itemIds,
        navigation: { answerChanges: 2, forwardOnly: true, itemSeconds: null, mustAnswer: true },
        questions: itemIds.length,
      },
    ]);

    for (const itemId of itemIds) {
      // oxlint-disable-next-line no-await-in-loop -- A forward-only section is answered in order.
      await pick({ index: 0, itemId, mockId: mock.id });
    }

    const saves = await inLockOrder(user.id, [
      () => pick({ index: 1, itemId: first, mockId: mock.id }),
      () => pick({ index: 2, itemId: first, mockId: mock.id }),
    ]);

    expect(saves).toStrictEqual([{ status: "saved" }, { status: "saved" }]);

    await expect(
      db.query.mockExamAnswers
        .findFirst({ where: { itemId: first, mockExamId: mock.id } })
        .then(foundRow),
    ).resolves.toMatchObject({ answer: { selectedIndex: 2 }, changes: 1 });
  });

  it("routes the next module from an answer saved just before the hand-in", async () => {
    const [first = "", easier = "", harder = ""] = await choiceItems(3);

    const { mock, user } = await sittingFixture([
      { itemIds: [first], questions: 1 },
      { questions: 1, routing: { easier: [easier], harder: [harder] } },
    ]);

    await inLockOrder<{ status: string }>(user.id, [
      () => pick({ index: 0, itemId: first, mockId: mock.id }),
      () => submitMockSection({ blockId: mock.id, input: {}, section: 0 }),
    ]);

    const stored = foundRow(await db.query.mockExams.findFirst({ where: { id: mock.id } }));

    expect(mockConditionsSchema.parse(stored.conditions).sections[1]?.itemIds).toStrictEqual([
      harder,
    ]);
  });

  it("grades an answer saved just before the final hand-in", async () => {
    const [first = ""] = await choiceItems(1);
    const { mock, user } = await sittingFixture([{ itemIds: [first], questions: 1 }]);

    await inLockOrder<{ status: string }>(user.id, [
      () => pick({ index: 0, itemId: first, mockId: mock.id }),
      () => finishMock({ blockId: mock.id, input: {} }),
    ]);

    await expect(
      db.query.mockExams.findFirst({ where: { id: mock.id } }).then(foundRow),
    ).resolves.toMatchObject({ result: { correct: 1 }, status: "handedIn" });
  });

  it("uses an answer change to fill a skipped question in the review", async () => {
    const itemIds = await choiceItems(3);
    const [first = "", second = "", last = ""] = itemIds;

    const { mock } = await sittingFixture([
      {
        itemIds,
        navigation: { answerChanges: 1, forwardOnly: true, itemSeconds: null, mustAnswer: false },
        questions: itemIds.length,
      },
    ]);

    await pick({ index: 0, itemId: last, mockId: mock.id });

    await expect(pick({ index: 0, itemId: first, mockId: mock.id })).resolves.toStrictEqual({
      status: "saved",
    });

    await expect(pick({ index: 0, itemId: second, mockId: mock.id })).resolves.toStrictEqual({
      status: "locked",
    });
  });

  describe("with the clock moving while a hand-in waits for the lock", () => {
    const START = new Date("2031-03-04T12:00:00Z");

    afterEach(() => {
      vi.useRealTimers();
    });

    async function handInAcross<T>(
      userId: string,
      { after, before, request }: { after: number; before: number; request: () => Promise<T> },
    ): Promise<T> {
      vi.setSystemTime(START.getTime() + before);
      const held = holdLearnerLock({ userId });
      const pid = await held.pid;
      const result = request();

      try {
        await waitForBlockedStatement(pid, LEARNER_LOCK);
        vi.setSystemTime(START.getTime() + after);
      } finally {
        held.release();
        await held.done;
      }

      return result;
    }

    it("answers expired when the mock runs out of time while its section is handed in", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(START);
      const { mock, user } = await sittingFixture([{ questions: 1 }, { questions: 1 }]);
      const expiresAfter = 30 * MS_PER_MINUTE;

      await expect(
        handInAcross(user.id, {
          after: expiresAfter + 1,
          before: expiresAfter - 1,
          request: () => submitMockSection({ blockId: mock.id, input: {}, section: 0 }),
        }),
      ).resolves.toMatchObject({ status: "expired" });
    });

    it("counts the last section as timed out when its clock runs out while it's handed in", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(START);
      const { mock, user } = await sittingFixture([{}]);
      const deadline = 20 * MS_PER_MINUTE;

      await handInAcross(user.id, {
        after: deadline + 1,
        before: deadline - 1,
        request: () => finishMock({ blockId: mock.id, input: {} }),
      });

      const stored = foundRow(await db.query.mockExams.findFirst({ where: { id: mock.id } }));

      expect(mockConditionsSchema.parse(stored.conditions).timedOutSections).toStrictEqual([0]);
    });
  });
});
