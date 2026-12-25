import { db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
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

    const followUp = foundRow(
      await db
        .insert(tables.followUps)
        .values({
          input: { goalId: goal.id },
          key: goal.id,
          kind: "rebuildGoalCurriculum",
          userId: user.id,
        })
        .returning(),
    );

    mockHookConflict(
      { returnValue: Promise.resolve(null), runId: "another-owner" },
      { tokens: /^goal-rebuild:/u },
    );

    await expect(rebuildGoalCurriculumWorkflow({ followUp, goalId: goal.id })).rejects.toThrow(
      /still being rebuilt/u,
    );

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      1,
    );

    await expect(
      db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ buildFailedAt: expect.any(Date) });
  });

  it("doesn't rebuild while research owed with it is still running after ten minutes", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "exam", planRevealedAt: null, userId: user.id });
    await planFixture({ goalId: goal.id });

    const followUp = foundRow(
      await db
        .insert(tables.followUps)
        .values({
          input: { goalId: goal.id },
          key: goal.id,
          kind: "rebuildGoalCurriculum",
          userId: user.id,
        })
        .returning(),
    );

    await db
      .insert(tables.followUps)
      .values({ input: { goalId: goal.id }, key: goal.id, kind: "researchGoal", userId: user.id });

    let waitedMs = 0;

    vi.mocked(sleep).mockImplementation(async (duration) => {
      waitedMs += Number(String(duration).slice(0, -1)) * 1000;

      // Research ends 20 minutes in, and a newer ask replaces this one, so its run ends there.
      if (waitedMs >= 20 * 60 * 1000) {
        await db
          .delete(tables.followUps)
          .where(matching.followUps({ kind: "researchGoal", userId: user.id }));

        await db
          .update(tables.followUps)
          .set({ revision: sql`${tables.followUps.revision} + ${1}` })
          .where(eq(tables.followUps.id, followUp.id));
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

      const followUp = foundRow(
        await db
          .insert(tables.followUps)
          .values({
            input: { goalId: goal.id },
            key: goal.id,
            kind: "rebuildGoalCurriculum",
            userId: user.id,
          })
          .returning(),
      );

      await (ending === "done"
        ? db
            .delete(tables.followUps)
            .where(eq(tables.followUps.id, followUp.id))
            .returning()
            .then(foundRow)
        : db
            .update(tables.followUps)
            .set({ revision: sql`${tables.followUps.revision} + ${1}` })
            .where(eq(tables.followUps.id, followUp.id))
            .returning()
            .then(foundRow));

      await expect(
        rebuildGoalCurriculumWorkflow({ followUp, goalId: goal.id }),
      ).resolves.toMatchObject({ status: "ready" });

      await expect(
        db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
      ).resolves.toMatchObject({ generationRunId: "owner-run" });

      await expect(
        db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
      ).resolves.toMatchObject({ buildFailedAt: null });

      await expect(
        db.query.followUps.findMany({
          columns: { failedAt: true, revision: true },
          where: { userId: user.id },
        }),
      ).resolves.toStrictEqual(ending === "done" ? [] : [{ failedAt: null, revision: 1 }]);
    },
  );
});
