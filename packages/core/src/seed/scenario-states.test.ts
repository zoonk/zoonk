import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { findReachedUsageLimit } from "../entitlements/_utils/reached-usage-limit";
import { getMock } from "../exams/mocks/get-mock";
import { getLessonWaitingState } from "../lookahead/get-lesson-waiting-state";
import { getOnboarding } from "../view-models/onboarding/get-onboarding";
import { getTodayView } from "../view-models/today/get-today-view";
import { seedPersonaCopy } from "./seed";

async function seedPedro(state: "day-done" | "rest-day" | "onboarding-level") {
  const copy = await seedPersonaCopy({
    copyKey: crypto.randomUUID(),
    email: `${state}-${crypto.randomUUID()}@zoonk.test`,
    persona: "stocks",
    state,
  });

  mockSession(copy.userId);
  return copy;
}

describe("a persona's copy in a named scenario state", () => {
  it("opens an active mock with questions from the exam's reserve", async () => {
    const { goalId, userId } = await seedPersonaCopy({
      copyKey: crypto.randomUUID(),
      email: `mock-${crypto.randomUUID()}@zoonk.test`,
      persona: "exam",
      state: "mock-in-progress",
    });

    const sitting = await prisma.mockExam.findFirstOrThrow({ where: { goalId, status: "active" } });

    mockSession(userId);
    const view = await getMock(sitting.blockId ?? "");

    expect(view.status === "ready" && view.mock.status).toBe("running");
    expect(view.status === "ready" ? view.mock.questions : 0).toBeGreaterThan(0);

    await expect(
      prisma.mockItemUse.count({ where: { mockExamId: sitting.id } }),
    ).resolves.toBeGreaterThan(0);
  });

  it("opens the schedule question while an empty plan is being built", async () => {
    const { goalId, userId } = await seedPersonaCopy({
      copyKey: crypto.randomUUID(),
      email: `plan-${crypto.randomUUID()}@zoonk.test`,
      persona: "stocks",
      state: "plan-building",
    });

    mockSession(userId);

    await expect(getOnboarding({ goalId })).resolves.toMatchObject({
      onboarding: { generationId: `persona-wait-${goalId}`, steps: ["schedule", "plan"] },
      status: "ready",
    });

    await expect(
      prisma.plan.findUniqueOrThrow({ include: { items: true }, where: { goalId } }),
    ).resolves.toMatchObject({ items: [] });
  });

  it("keeps a private lesson in the learner's plan while its writer runs", async () => {
    const { goalId, userId } = await seedPersonaCopy({
      copyKey: crypto.randomUUID(),
      email: `lesson-${crypto.randomUUID()}@zoonk.test`,
      persona: "stocks",
      state: "lesson-writing",
    });

    const item = await prisma.planItem.findFirstOrThrow({
      include: { lesson: true },
      where: { lesson: { ownerId: userId }, plan: { goalId } },
    });

    const lessonId = item.lessonId ?? "";

    expect(item.lesson).toMatchObject({
      contentRunId: `persona-wait-${lessonId}`,
      contentStatus: "running",
      visibility: "private",
    });

    mockSession(userId);

    await expect(getLessonWaitingState({ lessonId })).resolves.toMatchObject({
      state: { status: "generating" },
      status: "ready",
    });
  });

  it("lands on Today with a settled study day", async () => {
    const { goalId } = await seedPedro("day-done");

    await expect(getTodayView({ goalId })).resolves.toMatchObject({
      status: "ready",
      today: { session: { state: "done" } },
    });

    await expect(
      prisma.studySession.findFirst({ orderBy: { localDate: "desc" }, where: { goalId } }),
    ).resolves.toMatchObject({
      endSnapshot: expect.objectContaining({ brainPower: expect.any(Number) }),
      endedAt: expect.any(Date),
      status: "completed",
    });
  });

  it("lands on Today with a rest day", async () => {
    const { goalId } = await seedPedro("rest-day");

    await expect(getTodayView({ goalId })).resolves.toMatchObject({
      status: "ready",
      today: { session: { state: "rest" } },
    });
  });

  it("opens the level question before the learner begins studying this goal", async () => {
    const { goalId, userId } = await seedPedro("onboarding-level");
    const result = await getOnboarding({ goalId });

    expect(result.status === "ready" && result.onboarding.steps[0]).toBe("level");
    await expect(prisma.studySession.count({ where: { goalId } })).resolves.toBe(0);

    await expect(
      prisma.goal.findMany({ select: { id: true }, where: { status: "active", userId } }),
    ).resolves.toStrictEqual([{ id: goalId }]);
  });

  it("is past its reveal: onboarding owes the plan's reveal again", async () => {
    const { goalId } = await seedPersonaCopy({
      copyKey: crypto.randomUUID().slice(0, 8),
      email: `reveal-${crypto.randomUUID()}@zoonk.test`,
      persona: "hugeGoal",
      state: "reveal",
    });

    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(goal.planRevealedAt).toBeNull();
  });

  it("is at its level check: onboarding owes placement, then the plan's reveal", async () => {
    const { goalId, userId } = await seedPersonaCopy({
      copyKey: crypto.randomUUID().slice(0, 8),
      email: `placement-${crypto.randomUUID()}@zoonk.test`,
      persona: "stocks",
      state: "placement",
    });

    mockSession(userId);
    const result = await getOnboarding({ goalId });

    expect(result.status === "ready" && result.onboarding.steps).toStrictEqual([
      "placement",
      "plan",
    ]);
  });

  it("has used up the free lessons or the day's mind maps, as the product's own check reads it", async () => {
    const used = await Promise.all(
      (["lessons-used-up", "maps-used-up"] as const).map(async (state) => {
        const { userId } = await seedPersonaCopy({
          copyKey: crypto.randomUUID().slice(0, 8),
          email: `${state}-${crypto.randomUUID()}@zoonk.test`,
          persona: "hugeGoal",
          state,
        });

        const kind = state === "lessons-used-up" ? "lessonStart" : "mindMap";
        return findReachedUsageLimit({ kind, tier: "free", userId });
      }),
    );

    expect(used.every((limit) => limit !== null)).toBe(true);
  });
});
