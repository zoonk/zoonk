import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { listOwed } from "../_test-utils/follow-ups";
import { admitGoalRebuild } from "../goals/admit-goal-rebuild";
import { repairCareerPlans } from "./repair-career-plans";

async function signInStaff(scopes: string[]) {
  const admin = await userFixture({ role: "admin" });

  const { accessToken } = await cliTokenFixture({
    scopes: [...scopes, "offline_access"],
    user: admin,
  });

  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

async function researchedGoal(purpose: string) {
  const user = await userFixture();
  const goal = await goalFixture({ details: { purpose }, userId: user.id });
  const [syllabus, upload] = await Promise.all([sourceFixture(), sourceFixture()]);

  await prisma.goalSource.createMany({
    data: [
      { goalId: goal.id, origin: "research", sourceId: syllabus.id },
      { goalId: goal.id, origin: "upload", sourceId: upload.id },
    ],
  });

  return { goal, upload, user };
}

async function listedGoals() {
  const result = await repairCareerPlans({ apply: false });

  if (result.status !== "ready") {
    throw new Error(`The repair refused the login: ${result.status}`);
  }

  return result.goals.map((goal) => goal.goalId);
}

describe(repairCareerPlans, () => {
  it("drops a career change's researched syllabi and writes its plan again for free", async () => {
    const [career, deep] = await Promise.all([
      researchedGoal("careerChange"),
      researchedGoal("deep"),
    ]);

    await signInStaff([STAFF_READ_SCOPE]);

    const preview = await repairCareerPlans({ apply: false });

    expect(preview).toMatchObject({ rebuilt: 0, status: "ready" });

    expect(preview.status === "ready" && preview.goals).toContainEqual({
      goalId: career.goal.id,
      references: 1,
      revealed: true,
    });

    await expect(listedGoals()).resolves.not.toContain(deep.goal.id);

    await expect(repairCareerPlans({ apply: true })).resolves.toStrictEqual({
      status: "missingScope",
    });

    await signInStaff([STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]);
    await repairCareerPlans({ apply: true });

    await expect(
      prisma.goalSource.findMany({ select: { sourceId: true }, where: { goalId: career.goal.id } }),
    ).resolves.toStrictEqual([{ sourceId: career.upload.id }]);

    await expect(prisma.goalSource.count({ where: { goalId: deep.goal.id } })).resolves.toBe(2);
    await expect(listedGoals()).resolves.not.toContain(career.goal.id);

    const [owed] = await listOwed(career.user.id);

    expect(owed).toStrictEqual({
      input: { goalId: career.goal.id, repair: true },
      key: career.goal.id,
      kind: "rebuildGoalCurriculum",
    });

    const followUp = await prisma.followUp.findFirstOrThrow({
      where: { key: career.goal.id, kind: "rebuildGoalCurriculum" },
    });

    await expect(admitGoalRebuild({ followUp, goalId: career.goal.id })).resolves.toMatchObject({
      graphSaved: false,
    });

    await expect(prisma.usageRecord.count({ where: { userId: career.user.id } })).resolves.toBe(0);
  });
});
