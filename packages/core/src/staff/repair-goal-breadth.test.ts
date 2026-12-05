import {
  STAFF_PROPOSE_SCOPE,
  STAFF_READ_SCOPE,
  STAFF_REPAIR_SCOPE,
} from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { repairGoalBreadth } from "./repair-goal-breadth";

async function signInCli({
  role = "admin",
  scopes = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE],
}: { role?: "admin" | "user"; scopes?: string[] } = {}) {
  const user = await userFixture({ role });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

async function learnGoal(attrs: Partial<Parameters<typeof goalFixture>[0]> = {}) {
  const user = await userFixture();

  const goal = await goalFixture({
    details: { level: "none", purpose: "deep" },
    prompt: "Anemia em pacientes com insuficiência cardíaca",
    userId: user.id,
    ...attrs,
  });

  const plan = await planFixture({ goalId: goal.id });

  const finished = await planItemFixture({
    completedAt: new Date(),
    planId: plan.id,
    status: "done",
  });

  return { finished, goal };
}

function readGoal(goalId: string) {
  return prisma.goal.findUniqueOrThrow({
    select: { details: true, openingLessonId: true, openingSkill: true },
    where: { id: goalId },
  });
}

function owedRebuilds(goalId: string) {
  return prisma.followUp.count({ where: { key: goalId, kind: "rebuildGoalCurriculum" } });
}

describe(repairGoalBreadth, () => {
  it("previews with a staff read login, applies only with the repair scope, and refuses a learner", async () => {
    const { goal } = await learnGoal();

    const repair = (apply: boolean) =>
      repairGoalBreadth({ apply, breadth: "bounded", goalId: goal.id });

    await signInCli({ scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE] });

    await expect(repair(false)).resolves.toStrictEqual({
      after: "bounded",
      before: "field",
      status: "preview",
    });

    await expect(repair(true)).resolves.toStrictEqual({ status: "missingScope" });

    await signInCli({ role: "user" });

    await expect(repair(false)).resolves.toStrictEqual({ status: "forbidden" });

    vi.mocked(headers).mockResolvedValue(new Headers());

    await expect(repair(true)).resolves.toStrictEqual({ status: "unauthorized" });

    await expect(readGoal(goal.id)).resolves.toMatchObject({ details: goal.details });
    await expect(owedRebuilds(goal.id)).resolves.toBe(0);
  });

  it("saves the breadth and owes one rebuild, keeping finished lessons, and does nothing the second time", async () => {
    await signInCli();
    const [{ finished, goal }, opening] = await Promise.all([learnGoal(), libraryLessonFixture()]);

    await prisma.goal.update({
      data: { openingLessonId: opening.id, openingSkill: { skill: { key: "field-start" } } },
      where: { id: goal.id },
    });

    const repair = () => repairGoalBreadth({ apply: true, breadth: "bounded", goalId: goal.id });

    await expect(repair()).resolves.toStrictEqual({
      after: "bounded",
      before: "field",
      status: "applied",
    });

    await expect(repair()).resolves.toStrictEqual({
      after: "bounded",
      before: "bounded",
      status: "unchanged",
    });

    await expect(readGoal(goal.id)).resolves.toMatchObject({
      details: { breadth: "bounded", level: "none", purpose: "deep" },
      openingLessonId: null,
      openingSkill: null,
    });

    await expect(owedRebuilds(goal.id)).resolves.toBe(1);

    await expect(
      prisma.planItem.findUniqueOrThrow({ where: { id: finished.id } }),
    ).resolves.toMatchObject({ status: "done" });
  });

  it("finds no goal outside active typed learn goals", async () => {
    await signInCli();

    const [exam, paused, course] = await Promise.all([
      learnGoal({ kind: "exam" }),
      learnGoal({ status: "paused" }),
      learnGoal({ details: { courseStart: { chapterId: null } } }),
    ]);

    const results = await Promise.all(
      [exam, paused, course].map(({ goal }) =>
        repairGoalBreadth({ apply: true, breadth: "bounded", goalId: goal.id }),
      ),
    );

    expect(results).toStrictEqual([
      { status: "notFound" },
      { status: "notFound" },
      { status: "notFound" },
    ]);
  });
});
