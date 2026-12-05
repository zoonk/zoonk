import { prisma } from "@zoonk/db";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPlan } from "../plans/create-goal-plan";
import { runOwedSettlements } from "../sessions/_test-utils/owed-settlements";
import { readBlockPayload } from "../sessions/block-payload";
import { setStudyBlockSkipped } from "../sessions/set-study-block-skipped";
import { getChallenge } from "./get-challenge";
import { moveChallenge, undoChallengeMove } from "./move-challenge";
import { moveWeeklyChallenge, undoWeeklyChallengeMove } from "./move-weekly-challenge";

const MONDAY = new Date("2020-09-28T12:00:00Z");

const CHALLENGE_DAY = new Date("2020-10-11T12:00:00Z");
const LESSONS_PER_SKILL = 30;

async function setup() {
  const user = await userFixture();

  const library = await planLibraryFixture({
    skills: [{ lessons: LESSONS_PER_SKILL }, { lessons: LESSONS_PER_SKILL }],
  });

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes: 12,
    settings: { startDate: "2020-09-28" },
    userId: user.id,
  });

  await createGoalPlan({ goalId: goal.id, graph: library.graph });

  const challenge = await prisma.planItem.findFirstOrThrow({
    orderBy: [{ scheduledFor: "asc" }, { position: "asc" }, { id: "asc" }],
    where: { kind: "checkpoint", planId: plan.id },
  });

  vi.setSystemTime(CHALLENGE_DAY);

  const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

  const block = await studySessionBlockFixture({
    kind: "checkpoint",
    payload: {
      checkpoint: {
        kind: "weekly",
        mock: false,
        passMark: 5,
        phase: 0,
        rematch: false,
        timeLimitMinutes: null,
      },
      itemIds: [],
      planItemId: challenge.id,
    },
    position: 0,
    sessionId: session.id,
  });

  mockSession(user.id);

  return { block, challenge, plan, session, user };
}

async function readPlan(planId: string) {
  const { coveredShare, estimateHours, graph, inputsKey, items, phases, settings } =
    await prisma.plan.findUniqueOrThrow({
      include: { items: { orderBy: { position: "asc" } } },
      where: { id: planId },
    });

  return {
    coveredShare,
    estimateHours,
    graph,
    inputsKey,
    items: items.map(({ createdAt: _createdAt, updatedAt: _updatedAt, ...item }) => item),
    phases,
    settings,
  };
}

async function readToday(sessionId: string) {
  const { blocks, id, localDate, plannedMinutes, status } =
    await prisma.studySession.findUniqueOrThrow({
      include: { blocks: { orderBy: { position: "asc" } } },
      where: { id: sessionId },
    });

  return {
    blocks: blocks.map(({ createdAt: _createdAt, updatedAt: _updatedAt, ...block }) => block),
    id,
    localDate,
    plannedMinutes,
    status,
  };
}

async function challengeDates(planId: string) {
  const items = await prisma.planItem.findMany({
    orderBy: { scheduledFor: "asc" },
    where: { kind: "checkpoint", planId, status: "todo" },
  });

  return items.map((item) => item.scheduledFor?.toISOString().slice(0, 10));
}

async function statusOf(blockId: string) {
  const block = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } });
  return block.status;
}

describe(moveWeeklyChallenge, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MONDAY);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("refuses a stale session move onto a closed Monday without skipping its block", async () => {
    const { block, plan, session } = await setup();

    await prisma.plan.update({
      data: { settings: { startDate: "2020-09-28", weekdayMinutes: [12, 0, 12, 12, 12, 12, 12] } },
      where: { id: plan.id },
    });

    const [beforePlan, beforeToday] = await Promise.all([readPlan(plan.id), readToday(session.id)]);

    await expect(
      moveWeeklyChallenge({ blockId: block.id, input: { timeZone: "UTC" } }),
    ).resolves.toStrictEqual({ error: "badMove", status: "invalid" });

    await expect(readPlan(plan.id)).resolves.toStrictEqual(beforePlan);
    await expect(readToday(session.id)).resolves.toStrictEqual(beforeToday);
  });

  it("moves the week's challenge to Monday through the plan, and undo brings it back", async () => {
    const { block, challenge, plan } = await setup();

    expect(challenge.scheduledFor?.toISOString().slice(0, 10)).toBe("2020-10-11");

    const moved = await moveWeeklyChallenge({ blockId: block.id, input: { timeZone: "UTC" } });

    expect(moved).toMatchObject({ move: { date: "2020-10-12" }, status: "moved" });
    await expect(challengeDates(plan.id)).resolves.toContain("2020-10-12");
    await expect(challengeDates(plan.id)).resolves.not.toContain("2020-10-11");
    await expect(statusOf(block.id)).resolves.toBe("skipped");

    const changeId = moved.status === "moved" ? (moved.move.changeId ?? "") : "";

    await expect(
      undoWeeklyChallengeMove({ blockId: block.id, changeId, input: { timeZone: "UTC" } }),
    ).resolves.toStrictEqual({ status: "undone" });

    await expect(challengeDates(plan.id)).resolves.toContain("2020-10-11");
    await expect(statusOf(block.id)).resolves.toBe("pending");

    const [restored, back] = await Promise.all([
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } }),
      prisma.planItem.findFirstOrThrow({
        where: { kind: "checkpoint", planId: plan.id, scheduledFor: new Date("2020-10-11") },
      }),
    ]);

    expect(restored.payload).toMatchObject({ planItemId: back.id });
  });

  it.each(["session", "challenge"] as const)(
    "removes Put back from a learner-skipped challenge moved from the %s and restores the skip on Undo",
    async (entry) => {
      const { block, challenge } = await setup();
      const input = { timeZone: "UTC" };
      const target = { blockId: block.id, kind: "block" as const };

      const readBlock = () =>
        prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } });

      await expect(
        setStudyBlockSkipped({ ...input, skipRevision: null, skipped: true, target }),
      ).resolves.toMatchObject({ status: "applied" });

      const before = await readBlock();
      const { skipRevision, skippedAt } = readBlockPayload(before);

      expect(skippedAt).toBe(CHALLENGE_DAY.toISOString());

      await expect(getChallenge({ input, planItemId: challenge.id })).resolves.toMatchObject({
        challenge: { canMove: true },
        status: "ready",
      });

      const moved =
        entry === "session"
          ? await moveWeeklyChallenge({ blockId: block.id, input })
          : await moveChallenge({ input, planItemId: challenge.id });

      expect(moved).toMatchObject({ move: { date: "2020-10-12" }, status: "moved" });

      if (moved.status !== "moved" || !moved.move.changeId) {
        throw new Error("Expected the moved challenge and its Undo");
      }

      const movedBlock = await readBlock();

      expect(movedBlock.status).toBe("skipped");
      expect(readBlockPayload(movedBlock).skippedAt).toBeUndefined();

      const putBack = { ...input, skipRevision: skipRevision ?? null, skipped: false, target };

      await expect(setStudyBlockSkipped(putBack)).resolves.toStrictEqual({
        status: "notSkippable",
      });

      const undone =
        "planItemId" in moved.move && typeof moved.move.planItemId === "string"
          ? await undoChallengeMove({
              changeId: moved.move.changeId,
              input,
              planItemId: moved.move.planItemId,
            })
          : await undoWeeklyChallengeMove({
              blockId: block.id,
              changeId: moved.move.changeId,
              input,
            });

      expect(undone.status).toBe("undone");

      await expect(readBlock()).resolves.toMatchObject({
        payload: before.payload,
        status: "skipped",
      });

      await expect(setStudyBlockSkipped(putBack)).resolves.toMatchObject({ status: "applied" });
    },
  );

  it("leaves an unrelated weekly challenge skipped when undoing a move without a saved block", async () => {
    const { block, challenge, plan } = await setup();
    const input = { timeZone: "UTC" };

    const other = await prisma.planItem.findFirstOrThrow({
      where: { id: { not: challenge.id }, kind: "checkpoint", planId: plan.id },
    });

    await prisma.studySessionBlock.update({
      data: { payload: { ...readBlockPayload(block), planItemId: other.id } },
      where: { id: block.id },
    });

    await expect(
      setStudyBlockSkipped({
        ...input,
        skipRevision: null,
        skipped: true,
        target: { blockId: block.id, kind: "block" },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    const before = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } });
    const moved = await moveChallenge({ input, planItemId: challenge.id });

    if (moved.status !== "moved" || !moved.move.changeId || !moved.move.planItemId) {
      throw new Error("Expected the moved challenge and its Undo");
    }

    await expect(
      undoChallengeMove({
        changeId: moved.move.changeId,
        input,
        planItemId: moved.move.planItemId,
      }),
    ).resolves.toMatchObject({ status: "undone" });

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } }),
    ).resolves.toStrictEqual(before);
  });

  it("refills a started day whose last open block was the moved challenge", async () => {
    const { block, plan, session, user } = await setup();

    const lesson = await prisma.planItem.findFirstOrThrow({
      where: { kind: "lesson", lessonId: { not: null }, planId: plan.id },
    });

    await Promise.all([
      studySessionBlockFixture({
        completedAt: CHALLENGE_DAY,
        lessonId: lesson.lessonId,
        position: 1,
        sessionId: session.id,
        startedAt: CHALLENGE_DAY,
        status: "completed",
      }),
      prisma.studySession.update({
        data: { startedAt: CHALLENGE_DAY, status: "active" },
        where: { id: session.id },
      }),
    ]);

    await expect(
      moveWeeklyChallenge({ blockId: block.id, input: { timeZone: "UTC" } }),
    ).resolves.toMatchObject({ status: "moved" });

    await runOwedSettlements(user.id);

    await expect(
      prisma.studySession.findUniqueOrThrow({ where: { id: session.id } }),
    ).resolves.toMatchObject({ endedAt: null, status: "active" });

    await expect(
      prisma.studySessionBlock.count({
        where: { kind: "learn", sessionId: session.id, status: "pending" },
      }),
    ).resolves.toBeGreaterThan(0);
  });

  it.each(["session", "challenge"] as const)(
    "undo from the %s gives back the exact plan and today's session together",
    async (entry) => {
      const { block, challenge, plan, session } = await setup();

      const lesson = await prisma.planItem.findFirstOrThrow({
        where: { kind: "lesson", lessonId: { not: null }, planId: plan.id },
      });

      await Promise.all([
        studySessionBlockFixture({
          completedAt: CHALLENGE_DAY,
          estimatedMinutes: 4,
          lessonId: lesson.lessonId,
          payload: { planItemId: lesson.id, title: "The lesson already finished" },
          position: 1,
          sessionId: session.id,
          startedAt: CHALLENGE_DAY,
          status: "completed",
        }),
        studySessionBlockFixture({
          estimatedMinutes: 6,
          kind: "practice",
          payload: { itemIds: [], title: "Practice today's mistakes" },
          position: 2,
          sessionId: session.id,
        }),
        prisma.studySession.update({ data: { status: "active" }, where: { id: session.id } }),
      ]);

      const [beforePlan, beforeToday] = await Promise.all([
        readPlan(plan.id),
        readToday(session.id),
      ]);

      const moved =
        entry === "session"
          ? await moveWeeklyChallenge({ blockId: block.id, input: { timeZone: "UTC" } })
          : await moveChallenge({ input: { timeZone: "UTC" }, planItemId: challenge.id });

      expect(moved).toMatchObject({ move: { date: "2020-10-12" }, status: "moved" });

      if (moved.status !== "moved" || !moved.move.changeId) {
        throw new Error("Expected the moved challenge and its Undo");
      }

      await expect(statusOf(block.id)).resolves.toBe("skipped");

      const destination = await prisma.planItem.findFirstOrThrow({
        where: { kind: "checkpoint", planId: plan.id, scheduledFor: new Date("2020-10-12") },
      });

      const undone =
        entry === "session"
          ? await undoWeeklyChallengeMove({
              blockId: block.id,
              changeId: moved.move.changeId,
              input: { timeZone: "UTC" },
            })
          : await undoChallengeMove({
              changeId: moved.move.changeId,
              input: { timeZone: "UTC" },
              planItemId: destination.id,
            });

      expect(undone.status).toBe("undone");
      await expect(readPlan(plan.id)).resolves.toStrictEqual(beforePlan);
      await expect(readToday(session.id)).resolves.toStrictEqual(beforeToday);

      await expect(
        prisma.planItem.findUniqueOrThrow({ where: { id: challenge.id } }),
      ).resolves.toMatchObject({ scheduledFor: new Date("2020-10-11"), status: "todo" });
    },
  );

  it("moves only a pending weekly challenge of the learner's own, never onto or past the goal's date", async () => {
    const [{ block, plan, user }, other] = await Promise.all([setup(), userFixture()]);

    mockSession(other.id);

    await expect(moveWeeklyChallenge({ blockId: block.id, input: {} })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(user.id);

    await prisma.goal.update({
      data: { targetDate: new Date("2020-10-12") },
      where: { id: plan.goalId },
    });

    await expect(
      moveWeeklyChallenge({ blockId: block.id, input: { timeZone: "UTC" } }),
    ).resolves.toStrictEqual({ status: "notMovable" });

    await expect(challengeDates(plan.id)).resolves.toContain("2020-10-11");
    await expect(statusOf(block.id)).resolves.toBe("pending");

    await Promise.all([
      prisma.goal.update({ data: { targetDate: null }, where: { id: plan.goalId } }),
      prisma.studySessionBlock.update({ data: { status: "active" }, where: { id: block.id } }),
    ]);

    await expect(moveWeeklyChallenge({ blockId: block.id, input: {} })).resolves.toStrictEqual({
      status: "notMovable",
    });
  });
});
