import { prisma } from "@zoonk/db";
import { layOutPlanFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { learnerGoalFixture } from "../learner/_test-utils/learner-goal";
import { SESSION_NOW, daysAgo } from "./_test-utils/session-goal";
import { addRefreshPracticeBlock } from "./add-refresh-practice-block";
import { readBlockPayload } from "./block-payload";

async function setup() {
  const user = await userFixture();
  const fixture = await learnerGoalFixture({ itemsPerSkill: 2, phases: [2, 2], userId: user.id });

  await Promise.all(
    fixture.skills.map((skill, index) =>
      learnerSkillFixture({
        difficulty: 5,
        lastReviewedAt: index < 2 ? daysAgo(20) : SESSION_NOW,
        reps: 2,
        skillId: skill.id,
        stability: index < 2 ? 2 : 30,
        state: "learning",
        userId: user.id,
      }),
    ),
  );

  await layOutPlanFixture(fixture.plan.id);
  mockSession(user.id);
  return { ...fixture, user };
}

describe(addRefreshPracticeBlock, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("requires a session and the learner's own active goal", async () => {
    const { goal } = await setup();
    const input = { timeZone: "UTC" };

    mockSession(null);

    await expect(addRefreshPracticeBlock({ goalId: goal.id, input })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    const other = await userFixture();
    mockSession(other.id);

    await expect(addRefreshPracticeBlock({ goalId: goal.id, input })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(goal.userId);
    await prisma.goal.update({ data: { status: "paused" }, where: { id: goal.id } });

    await expect(addRefreshPracticeBlock({ goalId: goal.id, input })).resolves.toStrictEqual({
      status: "goalNotActive",
    });
  });

  it("goes on with the day's unfinished block that already asks the fading skills", async () => {
    const { goal, skills, user } = await setup();

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: new Date("2026-09-30"),
      userId: user.id,
    });

    const review = await studySessionBlockFixture({
      kind: "review",
      payload: {
        skillIds: [skills[0]?.id ?? ""],
        timing: { activeAt: SESSION_NOW.toISOString(), clock: null, elapsedMs: 0 },
      },
      sessionId: session.id,
      startedAt: SESSION_NOW,
      status: "active",
    });

    await expect(
      addRefreshPracticeBlock({ goalId: goal.id, input: { timeZone: "UTC" } }),
    ).resolves.toMatchObject({
      block: { id: review.id, status: "active" },
      sessionId: session.id,
      status: "ready",
    });

    await expect(
      prisma.studySessionBlock.count({ where: { sessionId: session.id } }),
    ).resolves.toBe(1);
  });

  it("starts a practice on only the fading skills, and a second tap goes on with it", async () => {
    const { goal, skills } = await setup();
    const input = { timeZone: "UTC" };

    const first = await addRefreshPracticeBlock({ goalId: goal.id, input });

    expect(first).toMatchObject({
      block: { areaId: null, kind: "practice", refresh: true, status: "active" },
      status: "ready",
    });

    const blockId = first.status === "ready" ? first.block.id : "";
    const block = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } });

    const items = await prisma.item.findMany({
      where: { id: { in: readBlockPayload(block).itemIds } },
    });

    const fading = new Set([skills[0]?.id, skills[1]?.id]);

    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => fading.has(item.skillId))).toBe(true);

    await expect(addRefreshPracticeBlock({ goalId: goal.id, input })).resolves.toMatchObject({
      block: { id: blockId },
      status: "ready",
    });
  });

  it("also practices a skill due later today, so Content's review count always has something to open", async () => {
    const { goal, skills, user } = await setup();
    const input = { timeZone: "UTC" };
    const dueLater = skills[2]?.id ?? "";

    await prisma.learnerSkill.updateMany({
      data: { due: daysAgo(-10), lastReviewedAt: SESSION_NOW, stability: 30 },
      where: { userId: user.id },
    });

    await prisma.learnerSkill.updateMany({
      data: { due: new Date(SESSION_NOW.getTime() + 6 * 3_600_000) },
      where: { skillId: dueLater, userId: user.id },
    });

    await itemFixture({ content: choiceItemContent(), skillId: dueLater });

    const result = await addRefreshPracticeBlock({ goalId: goal.id, input });

    expect(result).toMatchObject({ block: { kind: "practice" }, status: "ready" });

    const blockId = result.status === "ready" ? result.block.id : "";
    const block = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } });

    const items = await prisma.item.findMany({
      where: { id: { in: readBlockPayload(block).itemIds } },
    });

    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => item.skillId === dueLater)).toBe(true);
  });
});
