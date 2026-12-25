import { db, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { after } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { analytics } from "../_test-utils/test-boundaries";
import { trackOnboardingProgress } from "./track-onboarding-progress";

describe(trackOnboardingProgress, () => {
  it("queues analytics without waiting for its reads or delivery", async () => {
    const user = await userFixture();
    const onboardingId = crypto.randomUUID();
    const goal = await goalFixture({ details: { onboardingId }, userId: user.id });
    const pending: Parameters<typeof after>[0][] = [];

    vi.mocked(after).mockImplementation((work) => {
      pending.push(work);
    });

    trackOnboardingProgress({
      at: 1234,
      goalId: goal.id,
      question: "level",
      stage: "question_answered",
    });

    expect(analytics.trackServerEvent).not.toHaveBeenCalled();

    await Promise.all(pending.map((work) => (typeof work === "function" ? work() : work)));

    expect(analytics.trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        distinctId: user.id,
        properties: {
          at: 1234,
          goal_id: goal.id,
          onboarding_id: onboardingId,
          question: "level",
          stage: "question_answered",
        },
      }),
    );
  });

  it("respects the learner's usage-data choice", async () => {
    const user = await userFixture();
    await db.insert(tables.userLearningProfiles).values({ shareUsageData: false, userId: user.id });
    const goal = await goalFixture({ userId: user.id });
    const flush = runDeferredWork();
    trackOnboardingProgress({ at: 1234, goalId: goal.id, stage: "goal_created" });
    await flush();

    expect(analytics.trackServerEvent).not.toHaveBeenCalled();
  });
});
