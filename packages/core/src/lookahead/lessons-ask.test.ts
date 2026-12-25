import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { endLessonsAsk } from "./lessons-ask";

async function waitingPlan() {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });
  const askedAt = new Date("2026-09-30T12:00:00Z");
  const plan = await planFixture({ goalId: goal.id, lessonsAskedAt: askedAt });

  async function readAsk() {
    const saved = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));
    return saved.lessonsAskedAt;
  }

  return { askedAt, goal, readAsk };
}

describe(endLessonsAsk, () => {
  it("keeps the request live while an outline is still running", async () => {
    const { askedAt, goal, readAsk } = await waitingPlan();
    const course = await courseFixture({ outlineStatus: "running" });
    const input = { askedAt: askedAt.getTime(), goalId: goal.id, startedCourseIds: [course.id] };

    await endLessonsAsk(input);

    await expect(readAsk()).resolves.toStrictEqual(askedAt);

    await db
      .update(tables.courses)
      .set({ outlineStatus: "completed" })
      .where(eq(tables.courses.id, course.id));

    await endLessonsAsk(input);

    await expect(readAsk()).resolves.toBeNull();
  });

  it("keeps a newer request when an older preparation ends", async () => {
    const { askedAt, goal, readAsk } = await waitingPlan();

    await endLessonsAsk({
      askedAt: askedAt.getTime() - 1000,
      goalId: goal.id,
      startedCourseIds: [],
    });

    await expect(readAsk()).resolves.toStrictEqual(askedAt);
  });
});
