import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { learnerGoalFixture } from "./_test-utils/learner-goal";
import { listCurrentUserSkills } from "./list-current-user-skills";

function memory({
  daysAgo,
  recallDays = 0,
  stability,
}: {
  daysAgo: number;
  recallDays?: number;
  stability: number;
}) {
  const lastReviewedAt = new Date(Date.now() - daysAgo * MS_PER_DAY);

  return {
    difficulty: 5,
    due: new Date(lastReviewedAt.getTime() + stability * MS_PER_DAY),
    lastReviewedAt,
    recallDays,
    reps: recallDays + 1,
    stability,
    state: recallDays >= 3 ? ("mastered" as const) : ("learning" as const),
  };
}

describe(listCurrentUserSkills, () => {
  it("requires a signed-in learner", async () => {
    mockSession(null);

    await expect(listCurrentUserSkills({ goalId: crypto.randomUUID() })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });

  it("hides another learner's goal", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);
    const { goal } = await learnerGoalFixture({ itemsPerSkill: 0, rounds: [1], userId: owner.id });
    mockSession(other.id);

    await expect(listCurrentUserSkills({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("lists every skill of a goal's plan in order, New ones included", async () => {
    const user = await userFixture();

    const { chapters, goal, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      rounds: [2, 1],
      userId: user.id,
    });

    mockSession(user.id);

    await Promise.all([
      learnerSkillFixture({
        ...memory({ daysAgo: 1, recallDays: 3, stability: 40 }),
        skillId: skills[0]?.id ?? "",
        userId: user.id,
      }),
      learnerSkillFixture({
        ...memory({ daysAgo: 20, stability: 2 }),
        skillId: skills[1]?.id ?? "",
        userId: user.id,
      }),
    ]);

    const result = await listCurrentUserSkills({ goalId: goal.id });

    expect(result.status).toBe("ready");

    expect(
      result.status === "ready" &&
        result.skills.map((card) => [card.name, card.state, card.fading, card.areaTitle]),
    ).toStrictEqual([
      ["Skill 1", "mastered", false, "Chapter 1"],
      ["Skill 2", "learning", true, "Chapter 1"],
      ["Skill 3", "new", false, "Chapter 2"],
    ]);

    expect(result.status === "ready" && result.skills[2]?.areaId).toBe(chapters[1]?.id);
  });
});
