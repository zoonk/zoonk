import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { describe, expect, it, vi } from "vitest";
import {
  createExistingAccount,
  signInAsGuest,
  signInWithPassword,
} from "../../../auth/src/guests/_test-utils/guest-auth";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import * as milestoneAwards from "../milestones/award-milestones";
import * as blockCompletion from "./_utils/block-completion";
import { toBlockPayload } from "./block-payload";
import { finishStudyBlock } from "./finish-study-block";

async function readyToFinish(userId: string) {
  const [skill, goal] = await Promise.all([skillFixture(), goalFixture({ userId })]);

  const [session, item, plan] = await Promise.all([
    studySessionFixture({
      goalId: goal.id,
      missions: {
        picks: [
          { anchor: { blockKind: "review" }, kind: "review", total: 1 },
          { anchor: { blockKind: "learn" }, kind: "somethingNew", total: 1 },
        ],
        version: 1,
      },
      userId,
    }),
    itemFixture({ content: choiceItemContent(), skillId: skill.id }),
    planFixture({ goalId: goal.id, graph: { skills: plannedSkills([skill]) } }),
  ]);

  const [planItem, attempt] = await Promise.all([
    planItemFixture({ kind: "boss", planId: plan.id }),
    attemptFixture({ itemId: item.id, studySessionId: session.id, userId }),
  ]);

  const planItemId = planItem.id;

  const [block, ledger] = await Promise.all([
    studySessionBlockFixture({
      kind: "checkpoint",
      payload: toBlockPayload({
        checkpoint: {
          kind: "boss",
          mock: false,
          passMark: 1,
          rematch: false,
          timeLimitMinutes: null,
        },
        checkpointAnswers: [{ attemptId: attempt.id, itemId: item.id }],
        itemIds: [item.id],
        planItemId,
      }),
      position: 2,
      sessionId: session.id,
      startedAt: new Date(),
      status: "active",
    }),
    learningEventFixture({
      contentIds: { studySessionId: session.id },
      endedAt: null,
      kind: "session",
      seconds: 0,
      userId,
    }),
    studySessionBlockFixture({
      kind: "learn",
      position: 0,
      sessionId: session.id,
      status: "completed",
    }),
    studySessionBlockFixture({
      kind: "review",
      payload: toBlockPayload({
        capsules: [
          {
            format: "rapidFire",
            itemIds: [item.id],
            key: item.id,
            lessonId: null,
            skillIds: [],
            title: "Recall",
          },
        ],
      }),
      position: 1,
      sessionId: session.id,
      status: "completed",
    }),
  ]);

  await db
    .update(tables.learningEvents)
    .set({ endedAt: null })
    .where(eq(tables.learningEvents.id, ledger.id));

  return { block, ledger, planItemId, session };
}

async function waitForBlocked(pid: number) {
  return vi.waitFor(
    async () => {
      const waiting = (
        await db.execute<{ pid: number }>(sql`
        SELECT pid FROM pg_stat_activity
        WHERE datname = current_database() AND ${pid} = ANY(pg_blocking_pids(pid))
      `)
      ).rows;

      const [first] = waiting;

      if (!first) {
        throw new Error(`Expected a writer blocked by database session ${pid}.`);
      }

      return first.pid;
    },
    { interval: 10, timeout: 4000 },
  );
}

describe("block completion during guest linking", () => {
  it("recovers the linked account's completed block once", async () => {
    const [account, guest] = await Promise.all([
      createExistingAccount({ createdAt: new Date("2026-09-01T00:00:00Z") }),
      signInAsGuest(),
    ]);

    const { block, ledger, planItemId, session } = await readyToFinish(guest.guestId);
    mockGuestSession(guest.guestId);

    const finish = () =>
      finishStudyBlock({ blockId: block.id, input: { timeZone: "UTC" }, sessionId: session.id });

    const seen = Promise.withResolvers<null>();
    const permit = Promise.withResolvers<null>();
    const completeBlockMoment = blockCompletion.completeBlockMoment;

    // Gate after block commit while retaining real day settlement.
    const gatedMoment = vi
      .spyOn(blockCompletion, "completeBlockMoment")
      .mockImplementation(async (input) => {
        seen.resolve(null);
        await permit.promise;
        return completeBlockMoment(input);
      });

    const finished = Promise.allSettled([finish()]);

    try {
      await seen.promise;

      await expect(
        db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
      ).resolves.toMatchObject({ status: "completed" });

      const linkRelease = Promise.withResolvers<null>();
      const linkReady = Promise.withResolvers<number>();

      const linkHeld = db.transaction(
        async (transaction) => {
          await transaction.execute(sql`
            SELECT id FROM user_progress WHERE user_id = ${account.userId}::uuid FOR UPDATE
          `);

          const [backend] = (
            await transaction.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`)
          ).rows;

          linkReady.resolve(backend?.pid ?? 0);
          await linkRelease.promise;
        },
        { timeoutMs: 12_000 },
      );

      const accountPid = await linkReady.promise;

      const linking = Promise.allSettled([
        signInWithPassword({ email: account.email, headers: guest.headers }),
      ]);

      try {
        // Linking holds guest ownership but has not moved answers while waiting on account progress.
        const linkPid = await waitForBlocked(accountPid);
        permit.resolve(null);
        // Force settlement to wait on guest ownership before releasing the link.
        await waitForBlocked(linkPid);
      } finally {
        linkRelease.resolve(null);
        await linkHeld;
        await linking;
      }

      await expect(linking).resolves.toMatchObject([{ status: "fulfilled" }]);

      await expect(
        db.query.users.findFirst({ where: { id: guest.guestId } }),
      ).resolves.toBeUndefined();
    } finally {
      permit.resolve(null);
      await finished;
      gatedMoment.mockRestore();
    }

    await expect(finished).resolves.toMatchObject([
      { reason: { message: "Cannot lock a missing learner" }, status: "rejected" },
    ]);

    const transferred = foundRow(
      await db.query.userProgress.findFirst({ where: { userId: account.userId } }),
    );

    const paidBlock = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: block.id } }),
    );

    expect(paidBlock.brainPower).toBeGreaterThan(0);
    expect(transferred.totalBrainPower).toBe(BigInt(paidBlock.brainPower));

    const before = foundRow(
      await db
        .update(tables.userProgress)
        .set({ totalBrainPower: 7475n })
        .where(eq(tables.userProgress.userId, account.userId))
        .returning(),
    );

    await expect(
      db.query.milestones.findMany({ where: { userId: account.userId } }),
    ).resolves.toMatchObject([{ key: `trapHunter:${planItemId}`, kind: "badge" }]);

    await expect(
      db.query.studySessions.findFirst({ where: { id: session.id } }).then(foundRow),
    ).resolves.toMatchObject({ userId: account.userId });

    await expect(
      db.query.learningEvents.findFirst({ where: { id: ledger.id } }).then(foundRow),
    ).resolves.toMatchObject({ brainPower: 0, endedAt: null, userId: account.userId });

    mockSession(account.userId);

    await expect(finish()).resolves.toMatchObject({
      completion: { blockId: block.id, brainPower: paidBlock.brainPower },
      status: "ready",
    });

    await expect(finish()).resolves.toMatchObject({
      completion: { blockId: block.id, brainPower: paidBlock.brainPower, milestones: [] },
      status: "ready",
    });

    await expect(
      db.query.learningEvents.findFirst({ where: { id: ledger.id } }).then(foundRow),
    ).resolves.toMatchObject({ brainPower: 0, endedAt: null, userId: account.userId });

    await expect(
      db.query.userProgress.findFirst({ where: { userId: account.userId } }).then(foundRow),
    ).resolves.toMatchObject({ totalBrainPower: before.totalBrainPower });

    await expect(
      db.query.dailyProgress.findMany({ where: { userId: account.userId } }),
    ).resolves.toMatchObject([{ brainPowerEarned: paidBlock.brainPower, correctAnswers: 1 }]);

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    ).resolves.toMatchObject({
      ...paidBlock,
      payload: {
        ...(paidBlock.payload as object),
        missionResult: { completed: expect.any(Array) },
      },
    });

    const milestones = await db.query.milestones.findMany({ where: { userId: account.userId } });

    expect(milestones.map((row) => `${row.kind}:${row.key}`).toSorted()).toStrictEqual([
      `badge:trapHunter:${planItemId}`,
      "glasses:star",
    ]);

    expect(milestones.every((row) => row.shownAt === null)).toBe(true);
  });

  it("recovers an interrupted fight's milestones from the original rewards after later progress", async () => {
    const guest = await signInAsGuest();
    const { block, planItemId, session } = await readyToFinish(guest.guestId);
    mockGuestSession(guest.guestId);

    await db
      .update(tables.userProgress)
      .set({ totalBrainPower: 7400n })
      .where(eq(tables.userProgress.userId, guest.guestId));

    const finish = () =>
      finishStudyBlock({ blockId: block.id, input: { timeZone: "UTC" }, sessionId: session.id });

    const failedAward = vi
      .spyOn(milestoneAwards, "awardMilestones")
      .mockRejectedValueOnce(new Error("Milestone write interrupted"));

    try {
      await expect(finish()).rejects.toThrow("Milestone write interrupted");
    } finally {
      failedAward.mockRestore();
    }

    const paidBlock = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: block.id } }),
    );

    // Later learning must not replace the reward interval whose milestone write failed.
    const later = foundRow(
      await db
        .update(tables.userProgress)
        .set({ totalBrainPower: sql`${tables.userProgress.totalBrainPower} + ${10_000}` })
        .where(eq(tables.userProgress.userId, guest.guestId))
        .returning(),
    );

    const retried = await finish();
    const again = await finish();
    const milestones = await db.query.milestones.findMany({ where: { userId: guest.guestId } });

    const expected = [
      `badge:trapHunter:${planItemId}`,
      "belt:orange",
      "buddyStage:young",
      "glasses:star",
    ];

    expect(milestones.map((row) => `${row.kind}:${row.key}`).toSorted()).toStrictEqual(
      expected.toSorted(),
    );

    expect(retried).toMatchObject({
      completion: { blockId: block.id, brainPower: paidBlock.brainPower },
      status: "ready",
    });

    expect(
      retried.status === "ready"
        ? retried.completion.milestones.map((row) => `${row.kind}:${row.key}`).toSorted()
        : [],
    ).toStrictEqual(expected.filter((key) => !key.startsWith("badge:")).toSorted());

    expect(again).toMatchObject({ completion: { milestones: [] }, status: "ready" });

    await expect(
      db.query.userProgress.findFirst({ where: { userId: guest.guestId } }).then(foundRow),
    ).resolves.toStrictEqual(later);

    const saved = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: block.id } }),
    );

    expect(saved).toMatchObject(paidBlock);
    expect(saved.payload).toMatchObject({ story: { completionId: block.id, version: 1 } });

    expect(again.status === "ready" && again.completion.story).toStrictEqual(
      retried.status === "ready" && retried.completion.story,
    );
  });
});
