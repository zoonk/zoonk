import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { sleep } from "workflow";
import { mockHookConflict } from "../../../mocks/workflow";
import { rebuildGoalCurriculumWorkflow } from "./rebuild-goal-curriculum-workflow";

describe(rebuildGoalCurriculumWorkflow, () => {
  it("records terminal failure on its ask when the preceding rebuild wait expires", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ planRevealedAt: null, userId: user.id });
    await planFixture({ goalId: goal.id });

    const followUp = await prisma.followUp.create({
      data: {
        input: { goalId: goal.id },
        key: goal.id,
        kind: "rebuildGoalCurriculum",
        userId: user.id,
      },
    });

    mockHookConflict(
      { returnValue: Promise.resolve(null), runId: "another-owner" },
      { tokens: /^goal-rebuild:/u },
    );

    await expect(rebuildGoalCurriculumWorkflow({ followUp, goalId: goal.id })).rejects.toThrow(
      /still being rebuilt/u,
    );

    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(1);

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ buildFailedAt: expect.any(Date) });
  });

  it("doesn't rebuild while research owed with it is still running after ten minutes", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "exam", planRevealedAt: null, userId: user.id });
    await planFixture({ goalId: goal.id });

    const followUp = await prisma.followUp.create({
      data: {
        input: { goalId: goal.id },
        key: goal.id,
        kind: "rebuildGoalCurriculum",
        userId: user.id,
      },
    });

    await prisma.followUp.create({
      data: { input: { goalId: goal.id }, key: goal.id, kind: "researchGoal", userId: user.id },
    });

    let waitedMs = 0;

    vi.mocked(sleep).mockImplementation(async (duration) => {
      waitedMs += Number(String(duration).slice(0, -1)) * 1000;

      // Research ends 20 minutes in, and a newer ask replaces this one, so its run ends there.
      if (waitedMs >= 20 * 60 * 1000) {
        await prisma.followUp.deleteMany({ where: { kind: "researchGoal", userId: user.id } });

        await prisma.followUp.update({
          data: { revision: { increment: 1 } },
          where: { id: followUp.id },
        });
      }
    });

    await expect(
      rebuildGoalCurriculumWorkflow({ followUp, goalId: goal.id }),
    ).resolves.toMatchObject({ status: "ready" });

    expect(waitedMs).toBeGreaterThanOrEqual(20 * 60 * 1000);
  });

  it.each(["done", "replaced"] as const)(
    "ends as ready without taking the goal or failing its plan when its ask was %s",
    async (ending) => {
      const user = await userFixture();

      const goal = await goalFixture({
        generationRunId: "owner-run",
        planRevealedAt: null,
        userId: user.id,
      });

      await planFixture({ goalId: goal.id });

      const followUp = await prisma.followUp.create({
        data: {
          input: { goalId: goal.id },
          key: goal.id,
          kind: "rebuildGoalCurriculum",
          userId: user.id,
        },
      });

      await (ending === "done"
        ? prisma.followUp.delete({ where: { id: followUp.id } })
        : prisma.followUp.update({
            data: { revision: { increment: 1 } },
            where: { id: followUp.id },
          }));

      await expect(
        rebuildGoalCurriculumWorkflow({ followUp, goalId: goal.id }),
      ).resolves.toMatchObject({ status: "ready" });

      await expect(
        prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
      ).resolves.toMatchObject({ generationRunId: "owner-run" });

      await expect(
        prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      ).resolves.toMatchObject({ buildFailedAt: null });

      await expect(
        prisma.followUp.findMany({
          select: { failedAt: true, revision: true },
          where: { userId: user.id },
        }),
      ).resolves.toStrictEqual(ending === "done" ? [] : [{ failedAt: null, revision: 1 }]);
    },
  );
});
