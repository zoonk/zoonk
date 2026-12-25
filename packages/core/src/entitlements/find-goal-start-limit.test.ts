import { db, eq, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { findGoalStartLimit } from "./find-goal-start-limit";

describe(findGoalStartLimit, () => {
  it("says a free learner following three goals can't start another, while quick questions don't count", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await Promise.all([
      goalFixture({ kind: "explain", status: "active", userId: user.id }),
      goalFixture({ status: "active", userId: user.id }),
      goalFixture({ status: "active", userId: user.id }),
    ]);

    await expect(findGoalStartLimit()).resolves.toBeNull();

    await goalFixture({ status: "active", userId: user.id });

    await expect(findGoalStartLimit()).resolves.toStrictEqual({
      limit: 3,
      period: "total",
      resource: "activeGoals",
      tier: "free",
    });
  });

  it("names the goals followed before the day's new goals, and the day's once one is paused", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const [goal] = await Promise.all([
      goalFixture({ status: "active", userId: user.id }),
      goalFixture({ status: "active", userId: user.id }),
      goalFixture({ status: "active", userId: user.id }),
      usageRecordsFixture({ count: 3, kind: "goal", userId: user.id }),
    ]);

    await expect(findGoalStartLimit()).resolves.toMatchObject({ resource: "activeGoals" });

    await db.update(tables.goals).set({ status: "paused" }).where(eq(tables.goals.id, goal.id));

    await expect(findGoalStartLimit()).resolves.toStrictEqual({
      limit: 3,
      period: "day",
      resource: "goal",
      tier: "free",
    });
  });

  it("names the rolling cap before goals followed, since pausing one cannot open the window", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const createdAt = new Date(Date.now() - 5 * 86_400_000);

    await Promise.all([
      goalFixture({ status: "active", userId: user.id }),
      goalFixture({ status: "active", userId: user.id }),
      goalFixture({ status: "active", userId: user.id }),
      usageRecordsFixture({ count: 10, createdAt, kind: "goal", userId: user.id }),
    ]);

    await expect(findGoalStartLimit()).resolves.toStrictEqual({
      availableAt: null,
      limit: 10,
      period: "rolling30Days",
      resource: "goal",
      tier: "free",
    });
  });

  it("says a guest's one goal is taken", async () => {
    const guest = await userFixture();
    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));
    mockGuestSession(guest.id);

    await expect(findGoalStartLimit()).resolves.toBeNull();

    await usageRecordsFixture({ count: 1, kind: "goal", userId: guest.id });

    await expect(findGoalStartLimit()).resolves.toMatchObject({ tier: "guest" });
  });
});
