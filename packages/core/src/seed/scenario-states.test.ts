import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { libraryIds } from "../../../db/src/prisma/seed/library/library-ids";
import { mockSession } from "../_test-utils/mock-session";
import { getChallenge } from "../checkpoints/get-challenge";
import { findReachedUsageLimit } from "../entitlements/_utils/reached-usage-limit";
import { finishMock } from "../exams/mocks/finish-mock";
import { getMock } from "../exams/mocks/get-mock";
import { getLanguageConversation } from "../language/conversations/get-language-conversation";
import { getOnboarding } from "../view-models/onboarding/get-onboarding";
import { getTodayView } from "../view-models/today/get-today-view";
import { finishSeededLessonWriting } from "./finish-seeded-lesson-writing";
import { SEEDED_MOCK_RUN_ID } from "./persona-run-id";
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

  it("puts a private lesson with nothing written yet in the learner's plan, for a real writing run to start", async () => {
    const { goalId, opening, userId } = await seedPersonaCopy({
      copyKey: crypto.randomUUID(),
      email: `lesson-${crypto.randomUUID()}@zoonk.test`,
      persona: "stocks",
      state: "lesson-writing",
    });

    const item = await prisma.planItem.findFirstOrThrow({
      include: { lesson: true },
      where: { lesson: { ownerId: userId }, plan: { goalId } },
    });

    expect(opening).toStrictEqual({ id: item.lessonId, kind: "lesson-writing" });

    expect(item.lesson).toMatchObject({
      contentRunId: null,
      contentStatus: "pending",
      visibility: "private",
    });

    await expect(
      prisma.goal.findUniqueOrThrow({ include: { warmUp: true }, where: { id: goalId } }),
    ).resolves.toMatchObject({
      warmUp: {
        cards: [expect.any(Object), expect.any(Object), expect.any(Object)],
        status: "ready",
      },
    });

    await finishSeededLessonWriting(item.lessonId ?? "");

    const [written, source] = await Promise.all([
      prisma.lesson.findUniqueOrThrow({
        include: { _count: { select: { steps: true } } },
        where: { id: item.lessonId ?? "" },
      }),
      prisma.lesson.findFirstOrThrow({
        include: { _count: { select: { steps: { where: { retiredAt: null, staged: false } } } } },
        where: { normalizedTitle: item.lesson?.normalizedTitle, ownerId: null },
      }),
    ]);

    expect(written).toMatchObject({ contentRunId: null, contentStatus: "completed" });
    expect(written._count.steps).toBe(source._count.steps);
    expect(written._count.steps).toBeGreaterThan(0);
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

  it("sits Ana's mock with its timer running, leaving the questions other mocks draw as they were", async () => {
    const examBlueprintId = libraryIds.blueprint("enem", "pt");
    const drawable = { examBlueprintId, mockOnly: true, retiredAt: null };
    const before = await prisma.item.count({ where: drawable });

    const { goalId, opening, userId } = await seedPersonaCopy({
      copyKey: crypto.randomUUID().slice(0, 8),
      email: `mock-${crypto.randomUUID()}@zoonk.test`,
      persona: "exam",
      state: "mock-in-progress",
    });

    mockSession(userId);
    const sitting = await getMock(opening?.id ?? "");

    expect(sitting).toMatchObject({
      mock: {
        current: { questions: expect.arrayContaining([expect.anything()]) },
        status: "running",
      },
      status: "ready",
    });

    const deadline = sitting.status === "ready" ? sitting.mock.current?.deadline : undefined;

    expect(new Date(deadline ?? 0).getTime()).toBeGreaterThan(Date.now());

    await expect(getTodayView({ goalId })).resolves.toMatchObject({
      today: { session: { state: "underway" } },
    });

    await expect(prisma.item.count({ where: drawable })).resolves.toBe(before);
  });

  it("leaves Ana's mock ready to start, on questions the start draws", async () => {
    const { opening, userId } = await seedPersonaCopy({
      copyKey: crypto.randomUUID().slice(0, 8),
      email: `mock-${crypto.randomUUID()}@zoonk.test`,
      persona: "exam",
      state: "mock-ready",
    });

    mockSession(userId);

    await expect(getChallenge({ input: {}, planItemId: opening?.id ?? "" })).resolves.toMatchObject(
      { challenge: { access: "open", mock: true, status: "ready" }, status: "ready" },
    );

    await prisma.item.deleteMany({ where: { mockUses: { none: {} }, runId: SEEDED_MOCK_RUN_ID } });
  });

  it("answers Ana's running mock right, so handing it in offers to skip what she knows", async () => {
    const { opening, userId } = await seedPersonaCopy({
      copyKey: crypto.randomUUID().slice(0, 8),
      email: `mock-${crypto.randomUUID()}@zoonk.test`,
      persona: "exam",
      state: "mock-answered",
    });

    const blockId = opening?.id ?? "";
    mockSession(userId);

    await expect(getMock(blockId)).resolves.toMatchObject({ mock: { status: "running" } });
    await expect(finishMock({ blockId, input: {} })).resolves.toStrictEqual({ status: "finished" });

    const finished = await getMock(blockId);

    expect(finished).toMatchObject({ mock: { status: "finished" }, status: "ready" });

    const adapt = finished.status === "ready" ? finished.mock.adapt : null;

    expect(adapt?.skip.lessons).toBeGreaterThan(0);
    expect(adapt?.skip.topics.length).toBeGreaterThan(0);
  });

  it("opens Marcos's last finished call on its result, with what it earned", async () => {
    const { opening, userId } = await seedPersonaCopy({
      copyKey: crypto.randomUUID().slice(0, 8),
      email: `call-${crypto.randomUUID()}@zoonk.test`,
      persona: "language",
      state: "call-result",
    });

    mockSession(userId);
    const call = await getLanguageConversation(opening?.id ?? "");
    const result = call.status === "ready" ? call.conversation.result : null;

    expect(result?.stars).toBeGreaterThan(0);
    expect(result?.brainPower).toBeGreaterThan(0);
    expect(result?.feedback).toMatchObject({ kind: "call" });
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

  it("asks one narrow question, its day's next lesson saying what it settles in it", async () => {
    const { goalId, userId } = await seedPersonaCopy({
      copyKey: crypto.randomUUID().slice(0, 8),
      email: `narrow-${crypto.randomUUID()}@zoonk.test`,
      persona: "stocks",
      state: "narrow-goal",
    });

    mockSession(userId);

    const [goal, today] = await Promise.all([
      prisma.goal.findUniqueOrThrow({ include: { plan: true }, where: { id: goalId } }),
      getTodayView({ goalId }),
    ]);

    expect(goal).toMatchObject({
      details: expect.objectContaining({ breadth: "bounded" }),
      plan: { connectionsCheckedAt: expect.any(Date) },
      title: "Viver de dividendos",
    });

    const blocks = today.status === "ready" ? today.today.session.blocks : [];

    expect(blocks.filter((block) => block.goalConnection).length).toBeGreaterThan(0);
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
