import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { studySessionBlockFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getTrapHunterBadge } from "../milestones/milestone-rules";
import { answerBlockInOrder } from "../sessions/_test-utils/answer-block";
import {
  SESSION_NOW,
  checkpointItemFixture,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { settleQuestionBlock } from "../sessions/_utils/settle-question-block";
import { getBlockItemIds, readBlockPayload } from "../sessions/block-payload";
import { BRAIN_POWER_BONUS } from "../sessions/brain-power";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { startStudyBlock } from "../sessions/start-study-block";
import { getSession } from "../users/get-session";
import { getCheckpoint } from "./get-checkpoint";
import { startChallenge } from "./start-challenge";

async function reachedBoss() {
  const user = await userFixture();
  const fixture = await sessionGoalFixture({ lessons: 3, userId: user.id });
  const [first, second, third] = fixture.planItems;

  await Promise.all([
    db
      .update(tables.planItems)
      .set({ position: 5, stage: 2 })
      .where(eq(tables.planItems.id, foundRow(third).id)),
    db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(matching.planItems({ id: { in: [first?.id ?? "", second?.id ?? ""] } })),
  ]);

  const [boss] = await Promise.all([
    checkpointItemFixture({ kind: "boss", planId: fixture.plan.id, position: 2 }),
    checkpointItemFixture({ kind: "boss", planId: fixture.plan.id, position: 6, stage: 2 }),
  ]);

  await db
    .update(tables.plans)
    .set({ inputsKey: "stages:test" })
    .where(eq(tables.plans.id, fixture.plan.id));

  mockSession(user.id);

  const started = await startChallenge({ input: { afterWriting: true }, planItemId: boss.id });

  if (started.status !== "ready") {
    throw new Error(`Expected a started challenge, got ${started.status}`);
  }

  const { blockId, sessionId } = started.destination;
  const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));
  return { block, sessionId, user };
}

describe(getCheckpoint, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says upfront what the boss asks and what winning is worth, without the answers", async () => {
    const { block, sessionId } = await reachedBoss();
    const result = await getCheckpoint(block.id);

    expect(result).toMatchObject({
      checkpoint: {
        blockId: block.id,
        checklist: [],
        kind: "boss",
        mock: false,
        passMark: 5,
        reinforcementLessons: 0,
        rematch: false,
        result: null,
        reward: { badge: true, brainPower: BRAIN_POWER_BONUS.stageFight, glasses: "star" },
        sessionId,
        stage: 1,
      },
      status: "ready",
    });

    const questions = result.status === "ready" ? result.checkpoint.questions : [];

    expect(questions).toHaveLength(6);
    expect(questions[0]).toMatchObject({ answered: null, format: "multipleChoice" });
    expect(questions[0]).not.toHaveProperty("correctAnswer");
  });

  it("shows how a finished duel went, and no glasses left to earn once they're won", async () => {
    const { block, sessionId } = await reachedBoss();

    await startStudyBlock({ blockId: block.id, input: {}, sessionId });
    await answerBlockInOrder({ blockId: block.id, sessionId });
    const finished = await finishStudyBlock({ blockId: block.id, input: {}, sessionId });

    if (finished.status !== "ready") {
      throw new Error("Expected the finished duel");
    }

    const { brainPower } = finished.completion;

    await expect(getCheckpoint(block.id)).resolves.toMatchObject({
      checkpoint: {
        result: { brainPower: 440, correct: 6, passed: true, total: 6 },
        reward: { brainPower, glasses: null },
        status: "completed",
      },
      status: "ready",
    });
  });

  it("shows the fifth win before the completion story is assembled and keeps that count", async () => {
    const { block, sessionId, user } = await reachedBoss();

    await db
      .insert(tables.milestones)
      .values(
        Array.from({ length: 4 }, (_, index) => ({
          ...getTrapHunterBadge(`earlier-${index}`),
          earnedAt: new Date(0),
          userId: user.id,
        })),
      );

    await startStudyBlock({ blockId: block.id, input: {}, sessionId });
    await answerBlockInOrder({ blockId: block.id, sessionId });

    const [active, session] = await Promise.all([
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
      db.query.studySessions
        .findFirst({ where: { id: sessionId }, with: { blocks: true, goal: true } })
        .then(foundRow),
    ]);

    await expect(
      settleQuestionBlock({ block: active, session, timeZone: "UTC", userId: user.id }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(getCheckpoint(block.id)).resolves.toMatchObject({
      checkpoint: { result: { passed: true, wins: 5 } },
      status: "ready",
    });

    await db
      .insert(tables.milestones)
      .values({
        ...getTrapHunterBadge("later"),
        earnedAt: new Date(SESSION_NOW.getTime() + 1),
        userId: user.id,
      });

    const finished = await finishStudyBlock({ blockId: block.id, input: {}, sessionId });

    expect(finished.status === "ready" && finished.completion.story?.beats[0]).toMatchObject({
      kind: "duelOutcome",
      outcome: "won",
      wins: 5,
    });
  });

  it("keeps the checkpoint's status and abandonment flag together when finishing during a read", async () => {
    const { block, sessionId, user } = await reachedBoss();
    await startStudyBlock({ blockId: block.id, input: {}, sessionId });
    const row = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: block.id } }));

    await db
      .delete(tables.items)
      .where(matching.items({ id: { in: getBlockItemIds(readBlockPayload(row)) } }));

    const identity = await getSession();

    vi.mocked(getSession)
      .mockResolvedValueOnce(identity)
      .mockImplementationOnce(async () => {
        await finishStudyBlock({ blockId: block.id, input: {}, sessionId });
        return identity;
      });

    try {
      const result = await getCheckpoint(block.id);

      expect(result.status).toBe("ready");

      if (result.status !== "ready") {
        throw new Error("Expected the checkpoint");
      }

      expect(result.checkpoint).toMatchObject({
        endedWithoutQuestions: true,
        result: null,
        status: "skipped",
      });
    } finally {
      vi.mocked(getSession).mockReset();
      mockSession(user.id);
    }

    await expect(getCheckpoint(block.id)).resolves.toMatchObject({
      checkpoint: { endedWithoutQuestions: true, result: null, status: "skipped" },
      status: "ready",
    });
  });

  it("keeps other learners' checkpoints and other blocks out of reach", async () => {
    const [{ block, sessionId, user }, other] = await Promise.all([reachedBoss(), userFixture()]);
    const lesson = await studySessionBlockFixture({ kind: "learn", position: 100, sessionId });

    mockSession(other.id);

    await expect(getCheckpoint(block.id)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(user.id);

    await expect(getCheckpoint(lesson.id)).resolves.toStrictEqual({ status: "notFound" });
    await expect(getCheckpoint("not-a-block")).resolves.toStrictEqual({ status: "notFound" });

    mockSession(null);

    await expect(getCheckpoint(block.id)).resolves.toStrictEqual({ status: "unauthorized" });
  });
});
