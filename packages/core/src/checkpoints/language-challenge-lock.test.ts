import { prisma } from "@zoonk/db";
import { layOutPlanFixture } from "@zoonk/testing/fixtures/goals";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getAllowance } from "../entitlements/get-allowance";
import { getGoalPlan } from "../plans/get-goal-plan";
import {
  SESSION_NOW,
  SESSION_TODAY,
  checkpointItemFixture,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { getChallenge } from "./get-challenge";
import { startChallenge } from "./start-challenge";

async function reachedLanguageChallenge({ dailyMinutes = 45, final = false, plus = false } = {}) {
  const user = await userFixture();

  const setup = await sessionGoalFixture({
    goal: { dailyMinutes, kind: "language", targetLanguage: "en" },
    lessons: 3,
    userId: user.id,
  });

  const later = setup.planItems.at(-1)!;
  await prisma.planItem.updateMany({ data: { status: "done" }, where: { planId: setup.plan.id } });

  if (!final) {
    await prisma.planItem.update({
      data: { phase: 1, position: 5, status: "todo" },
      where: { id: later.id },
    });
  }

  const boss = await checkpointItemFixture({
    kind: "boss",
    phase: final ? 1 : 0,
    planId: setup.plan.id,
    position: final ? 5 : 2,
    scheduledFor: SESSION_TODAY,
  });

  if (plus) {
    await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    });
  }

  await layOutPlanFixture(setup.plan.id);
  mockSession(user.id);
  return { ...setup, boss, user };
}

async function challengeOf(planItemId: string) {
  const result = await getChallenge({ input: {}, planItemId });

  if (result.status !== "ready") {
    throw new Error(`Expected challenge, got ${result.status}`);
  }

  return result.challenge;
}

describe("language challenges are Plus only", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([false, true])(
    "dates a reached challenge after tomorrow's rest day (Plus: %s)",
    async (plus) => {
      const { boss, goal, plan, user } = await reachedLanguageChallenge({ final: true, plus });

      await Promise.all([
        prisma.plan.update({
          data: {
            settings: { startDate: "2026-09-01", weekdayMinutes: [45, 45, 45, 45, 0, 45, 45] },
          },
          where: { id: plan.id },
        }),
        studySessionFixture({
          goalId: goal.id,
          localDate: SESSION_TODAY,
          status: "completed",
          userId: user.id,
        }),
      ]);

      const view = await getGoalPlan(goal.id);

      expect(view.status === "ready" && view.plan.phases.at(-1)?.checkpoint).toMatchObject({
        date: "2026-10-02",
        locked: !plus,
        planItemId: boss.id,
        when: "date",
      });
    },
  );

  it.each([false, true])(
    "locks the same call for Free and leaves lessons reachable (final: %s)",
    async (final) => {
      const { boss, goal, user } = await reachedLanguageChallenge({ final });

      await expect(challengeOf(boss.id)).resolves.toMatchObject({
        call: { targetLanguage: "en" },
        kind: final ? "finalBoss" : "boss",
        locked: true,
        questions: 0,
        status: "plusRequired",
      });

      await expect(startChallenge({ input: {}, planItemId: boss.id })).resolves.toStrictEqual({
        status: "plusRequired",
      });

      const view = await getGoalPlan(goal.id);

      expect(view.status === "ready" && view.plan.end).toStrictEqual(
        final ? { finishedOn: null, kind: "finished" } : null,
      );

      expect(view.status === "ready" && view.plan.currentPhase).toBe(1);

      await expect(
        prisma.planItem.findUniqueOrThrow({ where: { id: boss.id } }),
      ).resolves.toMatchObject({ status: "todo" });

      await expect(getAllowance()).resolves.toMatchObject({
        items: expect.arrayContaining([
          expect.objectContaining({ kind: "conversation", usedLast30Days: 0, usedToday: 0 }),
        ]),
      });

      await expect(prisma.languageConversation.count({ where: { userId: user.id } })).resolves.toBe(
        0,
      );
    },
  );

  it("leaves the call open and required for Plus", async () => {
    const { boss, goal } = await reachedLanguageChallenge({ final: true, plus: true });

    await expect(challengeOf(boss.id)).resolves.toMatchObject({
      call: { targetLanguage: "en" },
      locked: false,
      questions: 0,
    });

    await expect(startChallenge({ input: {}, planItemId: boss.id })).resolves.toMatchObject({
      status: "ready",
    });

    const view = await getGoalPlan(goal.id);

    expect(view.status === "ready" && view.plan.end).toBeNull();
  });
});
