import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { memoryFactFixture, memoryInsightFixture } from "@zoonk/testing/fixtures/memory";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockGuestSession, mockSession, mockSessionFailure } from "../../_test-utils/mock-session";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { getActiveGoalId, getTestGoal } from "../../goals/get-active-goal-id";
import { getActiveGoalPractice, getActiveGoalSettings } from "../../goals/get-active-goal-settings";
import { listCurrentUserGoalPaths } from "../../goals/list-current-user-goals";
import { loadMemoryExport } from "../../memory/_utils/memory-export";
import { getCurrentUserMemory } from "../../memory/get-current-user-memory";
import { getCurrentMemoryInsight } from "../../memory/insights/get-current-memory-insight";
import { findLearningProfileView } from "../../profile/_utils/learning-profile-view";
import { getLearningProfile } from "../../profile/get-learning-profile";
import * as profileFacts from "./learning-profile";
import { readActiveGoal, readLearningProfile } from "./learning-profile";
import * as requestClock from "./request-instant";

describe("learning profile request facts", () => {
  beforeEach(() => {
    mockSession(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("returns one complete actor-owned profile", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);

    const profile = await learningProfileFixture({
      learningNeeds: ["examplesFirst"],
      memoryEnabled: false,
      soundsEnabled: false,
      userId: owner.id,
    });

    const fact = await countDatabaseStatements(() => readLearningProfile(owner.id));

    expect(fact.result).toStrictEqual(profile);
    expect(fact.writes).toBe(0);
    await expect(readLearningProfile(other.id)).resolves.toBeNull();

    mockSession(owner.id);

    const view = await countDatabaseStatements(getLearningProfile);

    expect(view).toMatchObject({ result: { activeGoalId: null, soundsEnabled: false }, writes: 0 });
  });

  it.each(["paused", "archived"] as const)(
    "honors the stored %s selection only while the goal is still listed",
    async (status) => {
      const user = await userFixture();

      const [fallback, selected] = await Promise.all([
        goalFixture({ createdAt: new Date("2026-01-01"), userId: user.id }),
        goalFixture({ createdAt: new Date("2026-02-01"), status, userId: user.id }),
      ]);

      await learningProfileFixture({ activeGoalId: selected.id, userId: user.id });
      mockSession(user.id);

      const shown = status === "archived" ? fallback : selected;

      await expect(getActiveGoalId()).resolves.toBe(shown.id);
      await expect(getTestGoal()).resolves.toMatchObject({ id: shown.id });
      await expect(getTestGoal(fallback.id)).resolves.toMatchObject({ id: fallback.id });

      const named = await getTestGoal(selected.id);

      expect(named?.id).toBe(status === "archived" ? undefined : selected.id);

      await expect(getActiveGoalSettings()).resolves.toMatchObject({
        id: shown.id,
        status: shown.status,
        timezone: shown.timezone,
      });

      await expect(findActiveGoalId(user.id)).resolves.toBe(shown.id);
      await expect(readActiveGoal(user.id)).resolves.toStrictEqual(shown);

      const list = await countDatabaseStatements(listCurrentUserGoalPaths);

      expect(list.writes).toBe(0);
      expect(list.result?.activeGoalId).toBe(shown.id);

      expect(list.result?.goals.some((goal) => goal.id === selected.id)).toBe(
        status !== "archived",
      );
    },
  );

  it("rejects a stored goal owned by another learner without using the active fallback", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);

    const [selected] = await Promise.all([
      goalFixture({ userId: owner.id }),
      goalFixture({ userId: owner.id }),
    ]);

    if (!selected) {
      throw new Error("Missing selected fixture");
    }

    await learningProfileFixture({ activeGoalId: selected.id, userId: owner.id });
    await prisma.goal.update({ data: { userId: other.id }, where: { id: selected.id } });
    mockSession(owner.id);

    await expect(getActiveGoalId()).resolves.toBeNull();
    await expect(readActiveGoal(owner.id)).resolves.toBeNull();
    await expect(getActiveGoalSettings()).resolves.toBeNull();
    await expect(getTestGoal(selected.id)).resolves.toBeNull();

    await expect(getActiveGoalPractice(selected.id)).resolves.toStrictEqual({
      lessons: false,
      mistakes: { ready: 0 },
    });

    const list = await countDatabaseStatements(listCurrentUserGoalPaths);

    expect(list.writes).toBe(0);
    expect(list.result?.activeGoalId).toBeNull();
    expect(list.result?.goals.some((goal) => goal.id === selected.id)).toBe(false);
  });

  it("falls back to the earliest owned active goal only without a stored selection", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);

    const [first] = await Promise.all([
      goalFixture({ createdAt: new Date("2026-02-01"), userId: owner.id }),
      goalFixture({ createdAt: new Date("2026-03-01"), userId: owner.id }),
      goalFixture({ createdAt: new Date("2026-01-01"), status: "paused", userId: owner.id }),
      goalFixture({ createdAt: new Date("2025-01-01"), userId: other.id }),
    ]);

    mockSession(owner.id);

    await expect(getActiveGoalId()).resolves.toBe(first.id);
    await expect(getLearningProfile()).resolves.toMatchObject({ activeGoalId: null });

    await learningProfileFixture({ activeGoalId: null, userId: owner.id });

    await expect(getActiveGoalId()).resolves.toBe(first.id);

    const list = await countDatabaseStatements(listCurrentUserGoalPaths);

    expect(list.writes).toBe(0);
    expect(list.result?.activeGoalId).toBe(first.id);
  });

  it("keeps visitors query-free, supports guests, and propagates session failures", async () => {
    const visitor = await countDatabaseStatements(() =>
      Promise.all([getActiveGoalId(), getLearningProfile(), listCurrentUserGoalPaths()]),
    );

    expect(visitor).toStrictEqual({ result: [null, null, null], statements: 0, writes: 0 });

    const guest = await userFixture();
    mockGuestSession(guest.id);

    await expect(getActiveGoalId()).resolves.toBeNull();

    const goal = await goalFixture({ userId: guest.id });

    await expect(getActiveGoalId()).resolves.toBe(goal.id);

    const error = new Error("session unavailable");
    mockSessionFailure(error);

    await expect(getActiveGoalId()).rejects.toBe(error);
    await expect(getLearningProfile()).rejects.toBe(error);
    await expect(listCurrentUserGoalPaths()).rejects.toBe(error);
  });

  it("keeps write helpers independent of a previously loaded GET fact", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const profile = await learningProfileFixture({ soundsEnabled: false, userId: user.id });
    vi.spyOn(profileFacts, "readLearningProfile").mockResolvedValue(profile);

    await prisma.userLearningProfile.update({
      data: { activeGoalId: goal.id, soundsEnabled: true },
      where: { userId: user.id },
    });

    await expect(findActiveGoalId(user.id)).resolves.toBe(goal.id);

    await expect(findLearningProfileView({ userId: user.id })).resolves.toMatchObject({
      activeGoalId: goal.id,
      soundsEnabled: true,
    });
  });

  it("uses the same GET instant for memory expiry, insight recency and export time", async () => {
    const user = await userFixture();
    const instant = new Date("2026-07-12T12:00:00Z");

    const [fact, insight] = await Promise.all([
      memoryFactFixture({ expiresAt: new Date("2026-07-13T12:00:00Z"), userId: user.id }),
      memoryInsightFixture({ createdAt: new Date("2026-07-11T12:00:00Z"), userId: user.id }),
    ]);

    mockSession(user.id);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2030-01-01T12:00:00Z"));
    vi.spyOn(requestClock, "getRequestInstant").mockResolvedValue(instant);

    const reads = await countDatabaseStatements(() =>
      Promise.all([getCurrentUserMemory(), getCurrentMemoryInsight({}), loadMemoryExport(user.id)]),
    );

    expect(reads.writes).toBe(0);

    const [memory, current, exported] = reads.result;

    expect(memory?.facts.map((row) => row.id)).toStrictEqual([fact.id]);
    expect(current).toMatchObject({ insight: { id: insight.id }, status: "ready" });
    expect(exported.exportedAt).toStrictEqual(instant);
  });
});
