import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { session } from "../_test-utils/test-boundaries";
import { createPathGoals } from "./create-goals";
import { getPathGoal } from "./get-goal";
import { listCurrentUserGoalPaths } from "./list-current-user-goals";
import { updatePathGoal } from "./update-goal";

describe("goal entry points for a path", () => {
  it("creates a goal using database defaults and reads it without study time or a non-exam date", async () => {
    const user = await userFixture();

    session.getSession.mockResolvedValue({ user: { id: user.id } });

    const result = await createPathGoals({
      goals: [
        {
          kind: "learn",
          language: "en",
          prompt: "Learn about cloud formations",
          title: "Cloud formations",
        },
      ],
    });

    if (result.status !== "created" || !result.goals[0]) {
      throw new Error(`Could not create a path goal. Status ${result.status}.`);
    }

    const { id } = result.goals[0];
    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: id } });

    expect(plan.settings).toStrictEqual({});
    expect(result.goals[0]).not.toHaveProperty("dailyMinutes");

    await prisma.goal.update({ data: { targetDate: new Date("2030-11-10") }, where: { id } });

    const read = await getPathGoal(id);
    const list = await listCurrentUserGoalPaths();

    expect(read).toMatchObject({ goal: { examDate: null, id }, status: "ready" });
    expect(list).not.toHaveProperty("dailyMinutes");
    expect(list?.goals).toContainEqual(expect.objectContaining({ examDate: null, id }));
  });

  it("accepts an exam date and refuses to change a learning goal's old deadline", async () => {
    const user = await userFixture();

    session.getSession.mockResolvedValue({ user: { id: user.id } });

    const [exam, learning] = await Promise.all([
      goalFixture({ kind: "exam", userId: user.id }),
      goalFixture({ kind: "learn", targetDate: new Date("2030-05-10"), userId: user.id }),
    ]);

    await Promise.all([planFixture({ goalId: exam.id }), planFixture({ goalId: learning.id })]);

    const update = { targetDate: "2030-06-15" };

    await expect(updatePathGoal({ goalId: exam.id, input: update })).resolves.toMatchObject({
      goal: { examDate: update.targetDate },
      status: "updated",
    });

    await expect(updatePathGoal({ goalId: learning.id, input: update })).resolves.toStrictEqual({
      error: "notExam",
      status: "invalid",
    });

    const row = await prisma.goal.findUniqueOrThrow({ where: { id: learning.id } });

    expect(row.targetDate).toStrictEqual(new Date("2030-05-10"));
  });
});
