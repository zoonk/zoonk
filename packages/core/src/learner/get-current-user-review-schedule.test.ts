import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { learnerGoalFixture } from "./_test-utils/learner-goal";
import { getCurrentUserReviewSchedule } from "./get-current-user-review-schedule";

function overdue(daysAgo: number) {
  return {
    difficulty: 5,
    due: new Date(Date.now() - daysAgo * MS_PER_DAY),
    lastReviewedAt: new Date(Date.now() - (daysAgo + 3) * MS_PER_DAY),
    reps: 2,
    stability: 3,
    state: "learning" as const,
  };
}

describe(getCurrentUserReviewSchedule, () => {
  it("requires a signed-in learner", async () => {
    mockSession(null);

    await expect(getCurrentUserReviewSchedule({})).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });

  it("orders the goal's due skills by review priority", async () => {
    const user = await userFixture();

    const { goal, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      phases: [5],
      userId: user.id,
    });

    mockSession(user.id);

    await Promise.all(
      skills.map((skill, index) =>
        learnerSkillFixture({ ...overdue(index + 1), skillId: skill.id, userId: user.id }),
      ),
    );

    const result = await getCurrentUserReviewSchedule({ goalId: goal.id, timeZone: "UTC" });

    expect(result.status).toBe("ready");

    expect(
      result.status === "ready" && result.schedule.dueToday.map((review) => review.skillId),
    ).toStrictEqual(skills.toReversed().map((skill) => skill.id));
  });

  it("hides another learner's goal", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);
    const { goal } = await learnerGoalFixture({ itemsPerSkill: 0, phases: [1], userId: owner.id });
    mockSession(other.id);

    await expect(getCurrentUserReviewSchedule({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});
