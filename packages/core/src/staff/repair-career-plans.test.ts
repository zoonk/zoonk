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
import { requestGoalRebuild } from "../goals/goal-rebuild-follow-up";
import { repairCareerPlans } from "./repair-career-plans";

async function signInStaff(scopes: string[]) {
  const admin = await userFixture({ role: "admin" });

  const { accessToken } = await cliTokenFixture({
    scopes: [...scopes, "offline_access"],
    user: admin,
  });

  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

function structure(topic: string) {
  return { images: 0, pages: null, topic };
}

async function researchedGoal(purpose: string) {
  const user = await userFixture();
  const goal = await goalFixture({ details: { purpose }, userId: user.id });

  const [syllabus, regulation, upload] = await Promise.all([
    sourceFixture({ structure: structure("syllabus") }),
    sourceFixture({ structure: structure("regulation") }),
    sourceFixture(),
  ]);

  await prisma.goalSource.createMany({
    data: [
      { goalId: goal.id, origin: "research", sourceId: syllabus.id },
      { goalId: goal.id, origin: "research", sourceId: regulation.id },
      { goalId: goal.id, origin: "upload", sourceId: upload.id },
    ],
  });

  return { goal, kept: [regulation.id, upload.id].toSorted(), user };
}

async function listGoals() {
  const goals: { goalId: string; references: number; revealed: boolean }[] = [];
  let after: string | undefined;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the one before.
    const page = await repairCareerPlans({ after, apply: false });

    if (page.status !== "ready") {
      throw new Error(`The repair refused the login: ${page.status}`);
    }

    goals.push(...page.goals);
    after = page.next ?? undefined;
  } while (after);

  return goals;
}

async function applyAll() {
  let after: string | undefined;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the one before.
    const page = await repairCareerPlans({ after, apply: true });
    after = page.status === "ready" ? (page.next ?? undefined) : undefined;
  } while (after);
}

async function listedGoals() {
  const goals = await listGoals();
  return goals.map((goal) => goal.goalId);
}

describe(repairCareerPlans, () => {
  it("drops a career change's researched syllabi and writes its plan again for free, retries included", async () => {
    const [career, deep] = await Promise.all([
      researchedGoal("careerChange"),
      researchedGoal("deep"),
    ]);

    await signInStaff([STAFF_READ_SCOPE]);

    await expect(listGoals()).resolves.toContainEqual({
      goalId: career.goal.id,
      references: 1,
      revealed: true,
    });

    await expect(listedGoals()).resolves.not.toContain(deep.goal.id);

    await expect(repairCareerPlans({ apply: true })).resolves.toStrictEqual({
      status: "missingScope",
    });

    await signInStaff([STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]);

    await Promise.all([applyAll(), applyAll()]);

    const links = await prisma.goalSource.findMany({
      select: { sourceId: true },
      where: { goalId: career.goal.id },
    });

    expect(links.map((link) => link.sourceId).toSorted()).toStrictEqual(career.kept);
    await expect(prisma.goalSource.count({ where: { goalId: deep.goal.id } })).resolves.toBe(3);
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

    expect(followUp.revision).toBe(0);

    await expect(admitGoalRebuild({ followUp, goalId: career.goal.id })).resolves.toMatchObject({
      graphSaved: false,
    });

    await expect(prisma.usageRecord.count({ where: { userId: career.user.id } })).resolves.toBe(0);

    await prisma.followUp.update({ data: { failedAt: new Date() }, where: { id: followUp.id } });
    await requestGoalRebuild(career.goal);

    await expect(listOwed(career.user.id)).resolves.toMatchObject([
      { input: { goalId: career.goal.id, repair: true } },
    ]);
  });
});
