import { userFixture } from "@zoonk/testing/fixtures/users";
import { cacheTag } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { getGoalPath } from "./get-goal-plan";

const NOW = new Date("2020-09-28T12:00:00Z");

async function setup() {
  const user = await userFixture();

  const library = await planLibraryFixture({
    skills: Array.from({ length: 3 }, () => ({ lessons: 0, size: 12 })),
  });

  const { goal } = await unplannedGoalFixture({
    targetDate: new Date("2020-10-02T00:00:00Z"),
    userId: user.id,
  });

  mockSession(user.id);
  await createGoalPath({ goalId: goal.id, graph: library.graph });
  return { goal, user };
}

describe("the plan read", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date("2020-09-28T00:00:00Z"),
      currentInstant: NOW,
      timeZone: "UTC",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads the exact plan the API and the screens show, with the whole teaching path", async () => {
    const { goal, user } = await setup();
    vi.mocked(cacheTag).mockClear();
    const full = await getGoalPath(goal.id);
    const fullTags = vi.mocked(cacheTag).mock.calls;

    expect(full.status).toBe("ready");

    expect(full).toMatchObject({ plan: { examDate: null, numbers: { total: 36 } } });

    expect(fullTags.flat()).toStrictEqual(
      expect.arrayContaining([getGoalsCacheTag(user.id), getLearnerModelCacheTag(user.id)]),
    );
  });

  it("says what's missing and whose it is", async () => {
    const { goal } = await setup();
    const other = await userFixture();
    mockSession(other.id);

    await expect(getGoalPath(goal.id)).resolves.toStrictEqual({ status: "notFound" });
    await expect(getGoalPath(crypto.randomUUID())).resolves.toStrictEqual({ status: "notFound" });

    mockSession(null);

    await expect(getGoalPath(goal.id)).resolves.toStrictEqual({ status: "unauthorized" });
  });
});
