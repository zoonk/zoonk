import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { holdPlanLock, waitForBlockedStatement } from "../_test-utils/learner-lock";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { updatePathGoal } from "./update-path-goal";

async function countryGoal(countryDependent?: boolean) {
  const user = await userFixture();

  const goal = await goalFixture({
    details: countryDependent === undefined ? {} : { countryDependent },
    language: "pt",
    userId: user.id,
  });

  const plan = await planFixture({ goalId: goal.id });
  mockSession(user.id);
  return { goal, plan, user };
}

describe("content-country changes", () => {
  it("owes one same-goal rebuild after parallel duplicate changes, retaining the old plan", async () => {
    const { user, goal, plan } = await countryGoal(true);
    const lock = holdPlanLock({ planId: plan.id });
    const pid = await lock.pid;

    const pending = Promise.allSettled(
      [1, 2].map(() => updatePathGoal({ goalId: goal.id, input: { contentCountry: "PT" } })),
    );

    try {
      await waitForBlockedStatement(pid, /FOR UPDATE OF plan/u, 2);
    } finally {
      lock.release();
      await lock.done;
    }

    await expect(pending).resolves.toMatchObject([
      { status: "fulfilled", value: { status: "updated" } },
      { status: "fulfilled", value: { status: "updated" } },
    ]);

    await expect(
      db.query.followUps.findMany({ where: { kind: "rebuildGoalCurriculum", userId: user.id } }),
    ).resolves.toMatchObject([{ key: goal.id, revision: 0 }]);

    await expect(
      db.$count(
        tables.followUps,
        matching.followUps({ kind: "rebuildGoalCurriculum", userId: user.id }),
      ),
    ).resolves.toBe(1);

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentCountry: "PT", status: "active" });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ graph: plan.graph });
  });

  it("keeps the last country, rebuilds an older goal, and does not rebuild a general goal", async () => {
    const legacy = await countryGoal();
    await updatePathGoal({ goalId: legacy.goal.id, input: { contentCountry: "PT" } });
    await updatePathGoal({ goalId: legacy.goal.id, input: { contentCountry: "DE" } });

    await expect(
      db.query.goals.findFirst({ where: { id: legacy.goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentCountry: "DE", details: { countryDependent: true } });

    await expect(
      db.$count(
        tables.followUps,
        matching.followUps({ kind: "rebuildGoalCurriculum", userId: legacy.user.id }),
      ),
    ).resolves.toBe(1);

    const general = await countryGoal(false);
    await updatePathGoal({ goalId: general.goal.id, input: { contentCountry: "PT" } });

    await expect(
      db.$count(
        tables.followUps,
        matching.followUps({ kind: "rebuildGoalCurriculum", userId: general.user.id }),
      ),
    ).resolves.toBe(0);
  });

  it.each(["BR", null])(
    "rebuilds an older goal once when its first explicit country is its own: %s",
    async (contentCountry) => {
      const { goal, user } = await countryGoal();

      await Promise.all(
        [1, 2].map(() => updatePathGoal({ goalId: goal.id, input: { contentCountry } })),
      );

      await expect(
        db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
      ).resolves.toMatchObject({ details: { countryDependent: true } });

      const owed = await db.query.followUps.findMany({
        where: { key: goal.id, kind: "rebuildGoalCurriculum", userId: user.id },
      });

      expect(owed).toHaveLength(1);
      expect(owed[0]).toMatchObject({ revision: 0 });
    },
  );

  it("refuses another learner's goal, exams, language goals and unknown codes before writing", async () => {
    const { user, goal } = await countryGoal(true);
    const stranger = await userFixture();
    const other = await goalFixture({ userId: stranger.id });
    const exam = await goalFixture({ kind: "exam", userId: user.id });
    const language = await goalFixture({ kind: "language", userId: user.id });

    await expect(
      updatePathGoal({ goalId: other.id, input: { contentCountry: "PT" } }),
    ).resolves.toMatchObject({ status: "notFound" });

    await expect(
      updatePathGoal({ goalId: exam.id, input: { contentCountry: "PT" } }),
    ).resolves.toMatchObject({ status: "countryNotOffered" });

    await expect(
      updatePathGoal({ goalId: language.id, input: { contentCountry: "PT" } }),
    ).resolves.toMatchObject({ status: "countryNotOffered" });

    await expect(
      updatePathGoal({ goalId: goal.id, input: { contentCountry: "XX" } }),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(
      db.$count(
        tables.followUps,
        matching.followUps({ kind: "rebuildGoalCurriculum", userId: user.id }),
      ),
    ).resolves.toBe(0);

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentCountry: null });
  });

  it("switches the primary course with the new graph and keeps finished lessons", async () => {
    const { goal, plan } = await countryGoal(true);

    const [oldCourse, nextCourse, oldLibrary, nextLibrary] = await Promise.all([
      courseFixture(),
      courseFixture({ country: "PT" }),
      planLibraryFixture({ skills: [{ lessons: 2 }] }),
      planLibraryFixture({ skills: [{ lessons: 2 }] }),
    ]);

    await db
      .update(tables.goals)
      .set({ primaryCourseId: oldCourse.id })
      .where(eq(tables.goals.id, goal.id));

    await createGoalPath({ goalId: goal.id, graph: oldLibrary.graph });

    const first = foundRow(
      await db.query.planItems.findFirst({ where: { kind: "lesson", planId: plan.id } }),
    );

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.id, first.id));

    await createGoalPath({
      goalId: goal.id,
      graph: nextLibrary.graph,
      primaryCourseId: nextCourse.id,
    });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ primaryCourseId: nextCourse.id, status: "active" });

    await expect(
      db.query.planItems.findFirst({ where: { id: first.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "done" });
  });

  it("discards a superseded rebuild atomically and keeps the saved plan and course", async () => {
    const { goal, plan, user } = await countryGoal(true);

    const [oldCourse, nextCourse, library] = await Promise.all([
      courseFixture(),
      courseFixture({ country: "PT" }),
      planLibraryFixture({ skills: [{ lessons: 1 }] }),
    ]);

    await db
      .update(tables.goals)
      .set({ primaryCourseId: oldCourse.id })
      .where(eq(tables.goals.id, goal.id));

    const owed = foundRow(
      await db
        .insert(tables.followUps)
        .values({
          input: { goalId: goal.id },
          key: goal.id,
          kind: "rebuildGoalCurriculum",
          requestedAt: new Date(),
          revision: 1,
          userId: user.id,
        })
        .returning(),
    );

    await expect(
      createGoalPath({
        followUp: { id: owed.id, revision: 0 },
        goalId: goal.id,
        graph: library.graph,
        primaryCourseId: nextCourse.id,
      }),
    ).rejects.toThrow("newer content-country change");

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ graph: plan.graph });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ primaryCourseId: oldCourse.id, status: "active" });
  });
});
