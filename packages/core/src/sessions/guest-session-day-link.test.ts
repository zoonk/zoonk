import { found, prisma, queryRows, sql } from "@zoonk/db";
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

  await found(
    prisma.orm.public.LearningEvent.where({ id: ledger.id }).updateAll({ endedAt: null }),
  );

  return { block, ledger, planItemId, session };
}

async function waitForBlocked(pid: number) {
  return vi.waitFor(
    async () => {
      const waiting = await queryRows(
        sql`
        SELECT pid FROM pg_stat_activity
        WHERE datname = current_database() AND ${pid} = ANY(pg_blocking_pids(pid))
      `,
        { pid: "pg/int4@1" },
      );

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
        prisma.orm.public.StudySessionBlock.where({ id: block.id }).firstOrThrow(),
      ).resolves.toMatchObject({ status: "completed" });

      const linkRelease = Promise.withResolvers<null>();
      const linkReady = Promise.withResolvers<number>();

      const linkHeld = prisma.transaction(
        async (transaction) => {
          await queryRows(
            sql`
            SELECT id FROM user_progress WHERE user_id = ${account.userId}::uuid FOR UPDATE
          `,
            {},
            transaction,
          );

          const [backend] = await queryRows(
            sql`SELECT pg_backend_pid() AS pid`,
            { pid: "pg/int4@1" },
            transaction,
          );

          linkReady.resolve(backend?.pid ?? 0);
          await linkRelease.promise;
        },
        { timeout: 12_000 },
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
      await expect(prisma.orm.public.User.where({ id: guest.guestId }).first()).resolves.toBeNull();
    } finally {
      permit.resolve(null);
      await finished;
      gatedMoment.mockRestore();
    }

    await expect(finished).resolves.toMatchObject([
      { reason: { message: "Cannot lock a missing learner" }, status: "rejected" },
    ]);

    const transferred = await prisma.orm.public.UserProgress.where({
      userId: account.userId,
    }).firstOrThrow();

    const paidBlock = await prisma.orm.public.StudySessionBlock.where({
      id: block.id,
    }).firstOrThrow();

    expect(paidBlock.brainPower).toBeGreaterThan(0);
    expect(transferred.totalBrainPower).toBe(BigInt(paidBlock.brainPower));

    const before = await found(
      prisma.orm.public.UserProgress.where({ userId: account.userId }).updateAll({
        totalBrainPower: 7475n,
      }),
    );

    await expect(
      prisma.orm.public.Milestone.where({ userId: account.userId }).all(),
    ).resolves.toMatchObject([{ key: `trapHunter:${planItemId}`, kind: "badge" }]);

    await expect(
      prisma.orm.public.StudySession.where({ id: session.id }).firstOrThrow(),
    ).resolves.toMatchObject({ userId: account.userId });

    await expect(
      prisma.orm.public.LearningEvent.where({ id: ledger.id }).firstOrThrow(),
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
      prisma.orm.public.LearningEvent.where({ id: ledger.id }).firstOrThrow(),
    ).resolves.toMatchObject({ brainPower: 0, endedAt: null, userId: account.userId });

    await expect(
      prisma.orm.public.UserProgress.where({ userId: account.userId }).firstOrThrow(),
    ).resolves.toMatchObject({ totalBrainPower: before.totalBrainPower });

    await expect(
      prisma.orm.public.DailyProgress.where({ userId: account.userId }).all(),
    ).resolves.toMatchObject([{ brainPowerEarned: paidBlock.brainPower, correctAnswers: 1 }]);

    await expect(
      prisma.orm.public.StudySessionBlock.where({ id: block.id }).firstOrThrow(),
    ).resolves.toMatchObject({
      ...paidBlock,
      payload: {
        ...(paidBlock.payload as object),
        missionResult: { completed: expect.any(Array) },
      },
    });

    const milestones = await prisma.orm.public.Milestone.where({ userId: account.userId }).all();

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

    await found(
      prisma.orm.public.UserProgress.where({ userId: guest.guestId }).updateAll({
        totalBrainPower: 7400n,
      }),
    );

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

    const paidBlock = await prisma.orm.public.StudySessionBlock.where({
      id: block.id,
    }).firstOrThrow();

    // Later learning must not replace the reward interval whose milestone write failed.
    const later = await found(
      prisma.orm.public.UserProgress.where({ userId: guest.guestId }).updateAll(
        (current, { fns }) => ({ totalBrainPower: fns.add(current.totalBrainPower, 10_000n) }),
      ),
    );

    const retried = await finish();
    const again = await finish();
    const milestones = await prisma.orm.public.Milestone.where({ userId: guest.guestId }).all();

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
      prisma.orm.public.UserProgress.where({ userId: guest.guestId }).firstOrThrow(),
    ).resolves.toStrictEqual(later);

    const saved = await prisma.orm.public.StudySessionBlock.where({ id: block.id }).firstOrThrow();

    expect(saved).toMatchObject(paidBlock);
    expect(saved.payload).toMatchObject({ story: { completionId: block.id, version: 1 } });

    expect(again.status === "ready" && again.completion.story).toStrictEqual(
      retried.status === "ready" && retried.completion.story,
    );
  });
});
