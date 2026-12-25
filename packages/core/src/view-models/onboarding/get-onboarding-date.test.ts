import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { describe, expect, it } from "vitest";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { getPathOnboarding } from "./get-onboarding";

describe(getPathOnboarding, () => {
  it("says an exam's saved date has passed when it asks for the date again", async () => {
    const user = await signInLearner();

    const goal = await goalFixture({
      details: { answered: ["targetDate"] },
      kind: "exam",
      targetDate: new Date("2020-10-01T00:00:00.000Z"),
      userId: user.id,
    });

    const result = await getPathOnboarding({ goalId: goal.id });

    expect(result).toMatchObject({
      onboarding: {
        dateProblem: { kind: "passed" },
        steps: expect.arrayContaining(["targetDate"]),
      },
      status: "ready",
    });
  });
});
