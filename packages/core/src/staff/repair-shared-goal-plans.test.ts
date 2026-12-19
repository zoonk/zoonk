import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { goalSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { listOwed } from "../_test-utils/follow-ups";
import { repairSharedGoalPlans } from "./repair-shared-goal-plans";

async function signInStaff(scopes: string[]) {
  const admin = await userFixture({ role: "admin" });

  const { accessToken } = await cliTokenFixture({
    scopes: [...scopes, "offline_access"],
    user: admin,
  });

  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

async function privateGoal(details: Record<string, unknown>) {
  const user = await userFixture();
  const course = await courseFixture({ userId: user.id, visibility: "private" });

  const goal = await goalFixture({
    details,
    kind: "exam",
    primaryCourseId: course.id,
    userId: user.id,
  });

  return { goal, user };
}

describe(repairSharedGoalPlans, () => {
  it("rebuilds, free for the learner, only the plans a class test or follow-up answers made private", async () => {
    const [classTest, followedUp, classified, withMaterial] = await Promise.all([
      privateGoal({ classTest: true }),
      privateGoal({ followUps: [{ answer: "Chemistry", question: "Which subjects?" }] }),
      privateGoal({}),
      privateGoal({ classTest: true }),
    ]);

    const upload = await sourceFixture({ visibility: "private" });
    await goalSourceFixture({ goalId: withMaterial.goal.id, sourceId: upload.id });

    await signInStaff([STAFF_READ_SCOPE]);

    const listed = await Promise.all(
      [classTest, followedUp, classified, withMaterial].map(({ goal }) =>
        repairSharedGoalPlans({ apply: false, goalId: goal.id }),
      ),
    );

    expect(
      listed.map((page) => (page.status === "ready" ? page.goals.length : null)),
    ).toStrictEqual([1, 1, 0, 0]);

    await expect(listOwed(classTest.user.id)).resolves.toStrictEqual([]);

    await expect(
      repairSharedGoalPlans({ apply: true, goalId: classTest.goal.id }),
    ).resolves.toStrictEqual({ status: "missingScope" });

    await signInStaff([STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]);

    await expect(
      repairSharedGoalPlans({ apply: true, goalId: classTest.goal.id }),
    ).resolves.toMatchObject({ rebuilt: 1, status: "ready" });

    await expect(listOwed(classTest.user.id)).resolves.toStrictEqual([
      {
        input: { admitted: true, goalId: classTest.goal.id },
        key: classTest.goal.id,
        kind: "rebuildGoalCurriculum",
      },
    ]);
  });
});
