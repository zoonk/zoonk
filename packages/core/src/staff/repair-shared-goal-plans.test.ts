import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { goalSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { listOwed } from "../_test-utils/follow-ups";
import { requestGoalRebuild } from "../goals/goal-rebuild-follow-up";
import { repairSharedGoalPlans } from "./repair-shared-goal-plans";

async function signInStaff(scopes: string[]) {
  const admin = await userFixture({ role: "admin" });

  const { accessToken } = await cliTokenFixture({
    scopes: [...scopes, "offline_access"],
    user: admin,
  });

  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

async function privateGoal(
  details: Record<string, unknown>,
  clarifications: { answer: string; choices: string[]; question: string }[] = [],
) {
  const user = await userFixture();
  const course = await courseFixture({ userId: user.id, visibility: "private" });
  const draft = await onboardingDraftFixture({ clarifications, userId: user.id });

  const goal = await goalFixture({
    details,
    kind: "exam",
    onboardingDraftId: draft.id,
    primaryCourseId: course.id,
    userId: user.id,
  });

  return { goal, user };
}

describe(repairSharedGoalPlans, () => {
  it("rebuilds, free for the learner, only the plans a class test or answered questions made private", async () => {
    const [classTest, followedUp, classified, withMaterial] = await Promise.all([
      privateGoal({ classTest: true }),
      privateGoal({}, [{ answer: "Chemistry", choices: [], question: "Which subjects?" }]),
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
    ).resolves.toMatchObject({ queued: 1, status: "ready" });

    await expect(listOwed(classTest.user.id)).resolves.toStrictEqual([
      {
        input: { goalId: classTest.goal.id, staffRepair: true },
        key: classTest.goal.id,
        kind: "rebuildGoalCurriculum",
      },
    ]);

    await expect(
      repairSharedGoalPlans({ apply: true, goalId: classTest.goal.id }),
    ).resolves.toMatchObject({ queued: 0, status: "ready" });
  });

  it("keeps a failed repair rebuild free for the learner when they retry it", async () => {
    const { goal, user } = await privateGoal({ classTest: true });

    await signInStaff([STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]);
    await repairSharedGoalPlans({ apply: true, goalId: goal.id });

    await prisma.followUp.updateMany({
      data: { failedAt: new Date() },
      where: { key: goal.id, kind: "rebuildGoalCurriculum" },
    });

    await requestGoalRebuild(await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }));

    await expect(listOwed(user.id)).resolves.toStrictEqual([
      {
        input: { goalId: goal.id, staffRepair: true },
        key: goal.id,
        kind: "rebuildGoalCurriculum",
      },
    ]);
  });
});
