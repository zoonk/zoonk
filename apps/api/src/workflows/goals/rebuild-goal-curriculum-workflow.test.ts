import { countRows, found, prisma } from "@zoonk/db";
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

    const followUp = await prisma.orm.public.FollowUp.create({
      input: { goalId: goal.id },
      key: goal.id,
      kind: "rebuildGoalCurriculum",
      userId: user.id,
    });

    mockHookConflict(
      { returnValue: Promise.resolve(null), runId: "another-owner" },
      { tokens: /^goal-rebuild:/u },
    );

    await expect(rebuildGoalCurriculumWorkflow({ followUp, goalId: goal.id })).rejects.toThrow(
      /still being rebuilt/u,
    );

    await expect(countRows(prisma.orm.public.FollowUp.where({ userId: user.id }))).resolves.toBe(1);

    await expect(
      prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({ buildFailedAt: expect.any(Date) });
  });

  it("doesn't rebuild while research owed with it is still running after ten minutes", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "exam", planRevealedAt: null, userId: user.id });
    await planFixture({ goalId: goal.id });

    const followUp = await prisma.orm.public.FollowUp.create({
      input: { goalId: goal.id },
      key: goal.id,
      kind: "rebuildGoalCurriculum",
      userId: user.id,
    });

    await prisma.orm.public.FollowUp.create({
      input: { goalId: goal.id },
      key: goal.id,
      kind: "researchGoal",
      userId: user.id,
    });

    let waitedMs = 0;

    vi.mocked(sleep).mockImplementation(async (duration) => {
      waitedMs += Number(String(duration).slice(0, -1)) * 1000;

      // Research ends 20 minutes in, and a newer ask replaces this one, so its run ends there.
      if (waitedMs >= 20 * 60 * 1000) {
        await prisma.orm.public.FollowUp.where({
          kind: "researchGoal",
          userId: user.id,
        }).deleteAndCount();

        await found(
          prisma.orm.public.FollowUp.where({ id: followUp.id }).updateAll((current, { fns }) => ({
            revision: fns.add(current.revision, 1),
          })),
        );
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

      const followUp = await prisma.orm.public.FollowUp.create({
        input: { goalId: goal.id },
        key: goal.id,
        kind: "rebuildGoalCurriculum",
        userId: user.id,
      });

      await (ending === "done"
        ? found(prisma.orm.public.FollowUp.where({ id: followUp.id }).deleteAll())
        : found(
            prisma.orm.public.FollowUp.where({ id: followUp.id }).updateAll((current, { fns }) => ({
              revision: fns.add(current.revision, 1),
            })),
          ));

      await expect(
        rebuildGoalCurriculumWorkflow({ followUp, goalId: goal.id }),
      ).resolves.toMatchObject({ status: "ready" });

      await expect(
        prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
      ).resolves.toMatchObject({ generationRunId: "owner-run" });

      await expect(
        prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow(),
      ).resolves.toMatchObject({ buildFailedAt: null });

      await expect(
        prisma.orm.public.FollowUp.where({ userId: user.id }).select("failedAt", "revision").all(),
      ).resolves.toStrictEqual(ending === "done" ? [] : [{ failedAt: null, revision: 1 }]);
    },
  );
});
