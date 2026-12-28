import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { changeGoalPath } from "../plans/change-goal-plan";
import { PATH_NOW, pathGoalFixture, pick, settleItems } from "./_test-utils/path-goal";
import { readNext } from "./_test-utils/play-stop";

describe("the daily review a learner turns off", () => {
  it("stays out of the day while it's off", async () => {
    freezeClock(PATH_NOW);
    const { goal, items } = await pathGoalFixture();
    await settleItems({ ids: [pick(items, 0).id] });

    await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ kind: "setReview", off: true, until: null }] },
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({ review: null });
  });
});
