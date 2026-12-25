import { db, foundRow } from "@zoonk/db";
import { builtPlanFixture } from "@zoonk/testing/fixtures/built-plan";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { describe, expect, it } from "vitest";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { markPlanRevealed } from "./mark-plan-revealed";

describe(markPlanRevealed, () => {
  it("makes the goal whose plan the learner starts the one they study", async () => {
    const user = await signInLearner();

    const [studying, revealed] = await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ planRevealedAt: null, userId: user.id }),
    ]);

    await builtPlanFixture({ goalId: revealed.id });
    await learningProfileFixture({ activeGoalId: studying.id, userId: user.id });

    await expect(markPlanRevealed(revealed.id)).resolves.toStrictEqual({
      onboardingMissions: null,
      status: "ready",
    });

    const profile = foundRow(
      await db.query.userLearningProfiles.findFirst({ where: { userId: user.id } }),
    );

    expect(profile.activeGoalId).toBe(revealed.id);
  });
});
